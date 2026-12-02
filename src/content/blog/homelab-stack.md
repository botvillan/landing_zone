---
title: "Shaped like a small company: the stack behind my homelab"
description: A tour of everything I run at home, from the Proxmox nodes and the pfSense VLANs up to Docker, single sign-on, Ansible, backups and monitoring, and the few habits that keep it from becoming a second job.
date: 2026-12-02
tags: [Homelab, Proxmox, pfSense, Networking, Docker, Ansible, Traefik, Authentik, Backups, Observability]
cover: "[[homelab-stack-cover.jpg]]"
---

People sometimes ask what's actually running in the cupboard. The honest answer is "more than I planned", and the longer answer is this post.

It didn't start with a design. It started with one box running a media server, and every year something got added because I needed it: a firewall I could read, a place to keep code, a login that worked everywhere, backups I trusted. At some point I noticed the list looked a lot like what a small company's IT has to cover. So this post walks through it in that order, from the hardware up, and spends most of its time on the part that matters more than any single tool: **how it stays manageable**.

> **The short version**
>
> Four Proxmox VE nodes, one of them at a second site. pfSense runs as a VM and splits the network into a LAN and three VLANs, with UniFi carrying them and Tailscale linking the two sites. Debian VMs run Docker, every compose file lives in git, and a self-hosted GitLab deploys changes. Everything web-facing goes through Traefik and Authentik, so there's one front door and one login. Ansible, driven from Semaphore, patches and hardens the hosts with a plan, a review and an automatic rollback. Backups go two ways with two tools. Prometheus, Loki and Grafana watch all of it, and alerts reach my phone and [a cockpit-style panel](/blog/master-caution-panel/).

## The stack, bottom to top

![Five layers: hardware (Proxmox nodes, UPS, UniFi), guests (pfSense VM, Debian Docker hosts, LXC, Proxmox Backup Server), containers (Docker, compose in git, Dockhand, Renovate), front door (Traefik, Let's Encrypt, Authentik, DNS) and services (GitLab, Outline, Home Assistant, Grafana and more)](/images/blog/homelab-stack/stack.svg?v=1)

*Each layer only needs to know about the one below it. That's most of the trick.*

None of the individual pieces is unusual. What makes it pleasant to run is that each layer has one job and one way of being changed:

- **Hardware** is small, quiet and boring on purpose. Four Proxmox VE nodes, a UPS watched through NUT, and UniFi switches and access points.
- **Guests** are VMs and LXC containers. The firewall is a VM, the Docker hosts are Debian VMs, and lightweight single-purpose services sit in LXCs.
- **Containers** run on those Debian hosts, defined as Docker Compose files in git. Dockhand gives me a UI across hosts when I want one, but git is where the truth lives.
- **The front door** is Traefik and Authentik: one place where certificates, routes and logins are handled.
- **Services** are what people in the house actually use, and the only layer anyone but me ever sees.

## Hypervisors: Proxmox, and why there are four

Proxmox VE does the heavy lifting. It's KVM and LXC with a good web UI, built-in backups, and an API that Ansible and my Homepage dashboard can both talk to. There are four nodes, and the reason isn't scale, it's **blast radius**: the firewall, the main Docker hosts and the backups don't all share one machine's reboot. One node lives at a **second site**, with its own DNS server, so the lab keeps a foothold outside the house.

The rule I hold myself to: a guest should be **disposable**. If a VM's configuration isn't in git or in a backup, it shouldn't exist. Patching Proxmox itself is an Ansible playbook that checks cluster quorum first and skips a node that isn't reachable instead of failing the whole run.

## The network

![The Internet reaches an ISP router and then a pfSense VM on a Proxmox node; pfSense routes to the main LAN, an IoT VLAN with AdGuard DNS and two more VLANs, carried by UniFi switches and Wi-Fi; a Tailscale tunnel links to a second site with OPNsense; logs, flows and SNMP go to Loki, Prometheus and Grafana](/images/blog/homelab-stack/network.svg?v=1)

*One router decides who talks to whom. The dots are traffic; the dashed line is the tunnel between sites.*

The network is where a homelab most often turns into a tangle, so it got the most thought.

**pfSense is the router and firewall**, running as a VM with VirtIO network cards. The ISP's router is reduced to a modem in front of it. pfSense does DHCP, DNS resolution with Unbound, the firewall rules between segments, and the link to the second site.

**VLANs keep things apart.** There's the main LAN for servers and computers, an **IoT VLAN** for cameras, plugs and sensors, and two more segments with their own rules. Each VLAN is a tagged network that UniFi's switches and access points carry, so a device's Wi-Fi network decides which segment it lands in. The IoT VLAN even gets its own DNS: AdGuard Home answers for it, with its own block lists, while every other network uses pfSense's resolver. Technitium runs as a second, independent DNS server.

**The second site sits behind OPNsense** and is joined to home with **Tailscale**. It's encrypted and peer-to-peer, and it needed no port forwarded on either side. To the rest of the lab, the far node is just another address.

**The network reports on itself.** pfSense sends its firewall logs, NetFlow records and SNMP counters to the monitoring stack, which turns them into "which device talks to where" and "is the line slow right now". I wrote that up in [seeing my own network](/blog/homelab-observability/).

## Containers, and one front door

Most services are Docker containers on Debian VMs, a few dozen of them across the hosts. Compose is the format: every stack is a folder with a `docker-compose.yml`, its own network, and a `.env` that stays out of git.

![Four steps: name lookup sends the request to Traefik, Traefik terminates TLS with a Let's Encrypt certificate, Authentik checks the login, and only then does the request reach the app](/images/blog/homelab-stack/request-path.svg?v=1)

*Every web service is reached the same way, whether it has its own login or not.*

Everything with a web UI sits behind **Traefik**. Local DNS points the domain at it, and it fetches and renews Let's Encrypt certificates on its own using the DNS challenge, so nothing has to be exposed to the internet to get a valid certificate. Routes come from container labels, or from a file for things that aren't containers, like the Proxmox and firewall UIs.

Then **Authentik** decides who gets in. Apps that support single sign-on use it directly; apps that don't get it in front of them through Traefik's forward-auth. Either way, it's **one login** for the whole house, and groups decide who sees what. Adding a new service is a Semaphore task that takes a name and a port and writes the route. The certificate and the login come along for free.

## How a change ships

![Two rows. Containers: git push, GitLab CI fast-forwards the host, docker compose up restarts only that stack, and update checkers flag new images. Hosts: Ansible plan, review, apply one host at a time, a dead-man timer, and a fresh login that must work, ending in either success with a notification or an automatic rollback](/images/blog/homelab-stack/change-flow.svg?v=1)

*Both rows follow the same rule: change it in git, and keep a way back.*

This is the part I'd keep if I had to throw everything else away.

**Containers.** I don't edit files on a server. I change the compose file in the repo, push, and a job on my self-hosted **GitLab** runner fast-forwards the copy on the host. `docker compose up -d` then touches only the stack that changed. Renovate and What's Up Docker tell me when an image has a new version, so updates are a decision instead of a surprise.

**Hosts.** OS updates, SSH settings, firewall rules and the security baseline are **Ansible**, run from **Semaphore**, a small web UI that keeps the SSH keys, the schedules and the logs. Every playbook works the same way:

1. **Plan.** A read-only run collects facts from every host in one round trip and prints exactly what would change.
2. **Review.** Warnings are shown, and anything risky blocks the run until I fix it.
3. **Apply,** one host at a time, stopping at the first failure.
4. **A dead-man switch** covers anything that could lock me out. Before touching SSH or the firewall, the playbook backs up the old files and arms a systemd timer that will restore them. Then it opens a **brand-new SSH session** with sudo. Only if that works is the timer disarmed.
5. **A note on the host** records what was applied and when, and one notification sums up the whole run.

It sounds like a lot of ceremony for a homelab. In practice it means I can change an SSH setting on every machine in one run and not worry about it.

## Backups, twice

![Whole VMs, Docker volumes and app data flow into a Proxmox Backup Server and a separate restic repository; kept for 14 daily, 8 weekly, 12 monthly and 3 yearly snapshots](/images/blog/homelab-stack/backups.svg?v=1)

*Two destinations, two tools, on purpose.*

- **Whole VMs and LXCs** go to **Proxmox Backup Server**, which deduplicates and can restore a whole machine in a few clicks.
- **Docker volumes and configs** go there too, through `proxmox-backup-client`, **encrypted on the host** before they leave it. That covers Home Assistant, Node-RED, GitLab and everything under the Docker folders.
- **App data by tier** goes through **Backrest**, a friendly UI over restic, to a separate repository over SFTP. GitLab writes its own dump at 02:45 so the 03:00 backup gets a consistent copy. Secrets and identity are their own tier.

Proxmox Backup Server runs verify jobs and garbage collection on a schedule; the restic repository is pruned weekly and spot-checked every month. A file is kept for 14 days, 8 weeks, 12 months and 3 years.

## Watching it all

The monitoring stack has [its](/blog/homelab-observability/) [own](/blog/master-caution-panel/) posts, so briefly:

- **Prometheus** scrapes every host (Linux and Windows), the disks' SMART data, GPUs, the UPS, Home Assistant and an hourly internet speed test.
- **Loki**, fed by Grafana Alloy, keeps firewall logs, NetFlow and DNS queries for 30 days, and **Graylog** collects syslog from the rest.
- **Grafana** is the one place to look, **Uptime Kuma** checks that services answer, and **Alertmanager** is the only thing that decides who gets told.
- Alerts arrive on my phone through a self-hosted **ntfy**, in a format you can read on a lock screen, and light up a panel on the wall.

Every alert rule is in git with a test, and CI refuses an alert that doesn't say which part of the house it belongs to.

![A 24-hour timeline: the GitLab dump at 02:45, backups from 03:00, Sunday pruning, a monthly integrity check, hourly speed tests from 06:00 to 23:00, and metrics every 15 seconds](/images/blog/homelab-stack/schedule.svg?v=1)

*What happens on a normal day while I'm not looking.*

## If this were a company

![A grid of twelve functions a small company's IT covers, each with the tools that cover it here: identity, source control, config management, secrets, network, monitoring, logs, paging, backup, docs, remote access and automation](/images/blog/homelab-stack/company.svg?v=1)

*The same boxes a ten-person startup would need to tick.*

Laid out like that, the overlap with a small company is hard to miss. Identity and single sign-on, source control and CI, configuration management, a secrets store (**Infisical**, with **Bitwarden** for the humans), a wiki (**Outline**) and whiteboards (**Excalidraw**), remote access (**Guacamole**, Termix, RustDesk), scheduled jobs (**Dagu** for scripts, **Node-RED** and **Home Assistant** for everything event-driven), and the network, monitoring and backups above.

I don't think the tools are the interesting part; any of them could be swapped for an equivalent. What carries over is the wiring: **one login, one alert path, one git history**, and every box rebuildable from git plus a short list of secrets.

## The habits that keep it small

A setup like this can easily eat every weekend. These are the habits that stop it:

- **If it isn't in git, it doesn't exist.** Compose files, Ansible, alert rules, dashboards (generated by a script, not clicked together), Traefik routes, even the Node-RED flows.
- **Read-only first.** Everything that changes a host can do a dry run, and I read it.
- **Always keep a way back.** Rollback timers for access changes, snapshots before upgrades, two backup tools.
- **One of everything.** One front door, one login, one alert path, one notification app. When something is wrong there's exactly one place to look.
- **Boring beats clever.** Debian, Compose and systemd timers. The clever bits are kept in small, well-commented corners.
- **Write it down.** Every repo starts with a short guide to itself, and that's also what makes an AI pair programmer like Claude Code useful on it instead of dangerous.

## Honest limits

- **It's still a home.** There's no second person on call, and some services have one copy on one host. The backups make that recoverable, not instant.
- **The tidy-up isn't finished.** A few older stacks still run from folders outside the main repo, and moving them into the same git-and-deploy flow is the next job.
- **Proxmox isn't fully in Ansible yet.** The nodes are patched by playbook, but the security baseline that covers the Debian hosts still has to learn their quirks before it's allowed to change them.

## What's next

1. **Every stack in one repo**, deployed the same way, with image updates as merge requests I approve instead of anything automatic.
2. **The baseline on Proxmox**, in report-only mode first, then one node at a time.
3. **A restore drill on a schedule**, because a backup only counts once it's been restored.

None of it is finished, and that's fine. The point was never a perfect lab. It's a small, honest copy of how I'd want a real company's IT to feel: quiet, written down, and easy to hand to someone else.
