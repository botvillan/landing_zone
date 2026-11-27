---
title: "A cockpit master caution panel for my homelab"
description: How I wired every alert in my homelab to an aircraft-style annunciator panel in Home Assistant, with blinking lights, MASTER CAUTION and MASTER FIRE, SNOOZE and QUIET NIGHT buttons that are really Alertmanager silences, phone notifications short enough to read on a lock screen, and an internet speed check that doesn't cry wolf.
date: 2026-11-27
tags: [Homelab, Home Assistant, Node-RED, Prometheus, Alertmanager, Grafana, Observability, Claude Code]
cover: "[[master-caution-panel-cover.jpg]]"
---

Two weeks ago I [got my network into Grafana](/blog/homelab-observability/). Since then the stack has grown: host monitoring replaced my old Checkmk, Home Assistant sensors raise alerts, and my phone buzzes when a disk runs hot. That's great until you realise you now have **three places to look** and a phone full of notifications that start with `Value: A=1, B=1, C=1`.

Meanwhile, on a wall-mounted dashboard, I had a half-finished toy: a cockpit-style *master caution* panel, the kind every airliner has above the pilot's knees. A few lights, a big amber MASTER CAUT button, and some Node-RED flows that turned lights on when a sensor crossed a threshold hard-coded in a switch node. Most of those flows pointed at sensors that no longer existed.

This post is about turning that toy into the one place that tells me, at a glance, whether anything in the house needs me.

> **The short version**
>
> Every alert rule, in Prometheus and Grafana, now carries a label saying which panel lights it turns on. Alertmanager is the single path: it sends one short notification to my phone and a small Node-RED "bridge" reads it every 15 seconds and sets the lights in Home Assistant. Aux lights show what's wrong *now*; the master lights latch until I press MASTER RESET. SNOOZE, DISABL and QUIET NIGHT are Alertmanager silences, so the phone and the panel can never disagree. Along the way I added an hourly internet speed test, a ping probe and notifications you can read in one glance. I built it in one long session with Claude Code.

## One path for every alert

![Prometheus and Grafana rules flow into Alertmanager, which notifies the phone and feeds a Node-RED bridge that drives the panel; the panel's buttons create silences back in Alertmanager](/images/blog/master-caution-panel/architecture.svg?v=1)

*Alertmanager is the only place that decides who gets told. The panel is a second "receiver", it just happens to be made of lights.*

The rule I set myself: **Prometheus decides, the panel only displays.** No threshold lives in Node-RED any more. If a value matters, it gets a Prometheus rule in git, with a test, and the panel learns about it from Alertmanager like the phone does.

That meant moving the old Node-RED checks out. Rack power, mains power cut, a site link and the alarm system all became entries in a small YAML file of Home Assistant watches, with the same thresholds they had before. The half that pointed at dead sensors simply went away.

## The panel

Here's the real thing, captured from my Home Assistant dashboard while I fired two test alerts at it:

![The real panel: all quiet, then MASTER FIRE, MASTER CAUT, OVHT, ENG and NET blinking, then steady after MASTER RESET, then dark when the alerts heal](/images/blog/master-caution-panel/panel-sequence.webp?v=1)

*Four states, in order: quiet, new alerts blinking, acknowledged with MASTER RESET, healed. SNOOZE (blue) was on so my phone stayed quiet during the demo.*

The layout is borrowed from a real annunciator:

- **MASTER FIRE** (red) and **MASTER CAUT** (amber) on the left. FIRE means a *critical* alert: a CPU over its safe temperature, an intrusion while the alarm is armed, the internet down. CAUT means "something needs me".
- **FAULT OVHT** and **FAULT LOAD**, two group lights: anything too hot, anything too busy.
- **Eight system lights**: ENG (servers), PWR (rack power), AIR (room and rack climate), BKP (backups), NET (internet and firewall), APU (mains power), STR (storage) and COMM (the monitoring itself).
- A **CONTROL** strip underneath: SNOOZE, DISABL, MASTER RESET, QUIET NIGHT and LAMP TEST.

It's all Home Assistant `input_boolean` helpers and a lot of `custom:button-card` styling, in three layouts for desktop, tablet and phone. A physical panel with real buttons can read the same helpers later.

## The one rule

My first plan had an AUTO CLEAR toggle, a "dim" state for healed-but-not-yet-acknowledged lights, and a paragraph explaining how AUTO CLEAR and MASTER RESET interacted. It was confusing even to me, so it went. What's left is one rule you can say out loud:

![Four stages: quiet; an alert makes ENG blink and MASTER CAUT latch; MASTER RESET turns the master off and leaves ENG steady; the alert heals and ENG goes dark](/images/blog/master-caution-panel/light-lifecycle.svg?v=1)

*Aux lights mean "now". Masters mean "since you last looked".*

- An aux light is **on while its alert is active**, and **blinks while it's new**.
- MASTER RESET says "I've seen it": masters go dark, blinking lights go steady.
- When the alert heals, its aux light goes dark by itself. Nothing to clear by hand.
- If something comes *and goes* while I'm out, the aux light is already dark but MASTER CAUT is still on. A **Log** view next to the panel has the last event and a 24-hour timeline from Home Assistant's own logbook, so there's no extra database to look after.

The bridge is about 150 lines of JavaScript in one Node-RED function. Every 15 seconds it asks Alertmanager for all alerts, works out which lights should be on, compares that with what Home Assistant shows, and only writes the differences. It keeps a little memory of which alerts it has already seen, and if Node-RED restarts it rebuilds that memory from the panel itself, so a restart never re-lights the masters.

## Which alert lights what

Every alert rule now has one extra label:

```yaml
- alert: CPUTemperatureHigh
  labels:
    severity: critical
    mcs: 'ENG OVHT'      # the lights; masters come from severity
```

That's the whole interface between the monitoring stack and the panel. Disk alerts say `STR`, the internet ones `NET`, a too-old backup `BKP`, and the alerts about the monitoring itself `COMM`. Home Assistant watches set it in their YAML entry, and Grafana's firewall rules carry it too.

The nice part is the safety net: the small tool that generates my Prometheus files now **fails CI if any alert rule has no `mcs` label or names a light that doesn't exist**. Adding an alert and forgetting the panel isn't possible any more, and neither is a typo like `EGN`.

There's also a new `info` level, below warning: it lights its aux light and nothing else. No master, no phone. The fish feeder's "feeds getting low" is info at 15 left, a warning at 10 and critical at 3.

## The buttons are silences

The obvious way to build SNOOZE is a timer in Node-RED that turns a "panel enabled" flag off for an hour. That's what the old flows did, and it had the classic problem: the panel thinks it's snoozed, the phone doesn't know, and they drift apart.

So the buttons don't hold any state. They create **Alertmanager silences**:

![A 24-hour timeline: SNOOZE is a 60-minute silence, QUIET NIGHT holds warnings until 07:00 while critical alerts still ring, DISABL lasts until switched off and is renewed every hour](/images/blog/master-caution-panel/silences.svg?v=1)

*Each button is one silence created by the panel. The bridge keeps the button in step with the silence, not the other way round.*

- **SNOOZE**: everything muted for 60 minutes, then back by itself.
- **QUIET NIGHT**: warnings and info held until 07:00, critical alerts still get through. It sits next to the scheduled quiet hours, for nights I go to bed early.
- **DISABL**: everything muted until I switch it off. Its silence is only 24 hours long and the bridge renews it every hour, so if Node-RED dies, notifications come back on their own. A separate rule reminds my phone every 12 hours that notifications are off, and that reminder can't be silenced by the panel.
- **MASTER RESET** acknowledges; **LAMP TEST** lights everything for five seconds.

![LAMP TEST: every light and button on the panel lit at once](/images/blog/master-caution-panel/lamp-test.png?v=1)

*LAMP TEST, the most satisfying button in the house.*

Because the silence is the truth, the panel's lights keep working while the phone is muted, a silence that expires flips its button off within a second, and a maintenance silence I create in Grafana takes that alert off the panel too, while the panel's own silences don't.

## Notifications that read like notifications

My phone notifications came from the notification server's built-in Alertmanager and Grafana templates. They're complete, and you can't read them on a lock screen.

![Before: a long notification with status, receiver, labels, a Value line and four long links. After: one title with an icon and the summary, one line naming the busiest processes, one short link](/images/blog/master-caution-panel/notifications.svg?v=1)

*Illustration with made-up names. Same alert, same data.*

[ntfy](https://ntfy.sh) can render Go templates itself: send the raw webhook JSON, add an `X-Template: yes` header, and put templates in `X-Title`, `X-Message` and `X-Priority`. Alertmanager can set HTTP headers on a webhook, and so can Grafana's webhook contact point, so the fix needed no extra container:

```text
X-Title:  {{if eq .status "resolved"}}{{"✅"}}{{else if eq (index .alerts 0).labels.severity "critical"}}{{"\U0001F534"}}{{else}}{{"\U0001F7E0"}}{{end}} {{(index .alerts 0).annotations.summary}}
```

Two small details that took a while: emoji go in as `\u` escapes so the HTTP header stays plain ASCII, and ntfy only templates the title, message and priority, not click actions or buttons, so the one link stays in the text. Priority now follows severity too, so a critical alert actually sounds different from a warning.

The CPU and temperature alerts also got a bit smarter on the way: a tiny `top` sampler on each Linux host writes the three busiest processes for Prometheus, so the alert says *which* process is eating the CPU. On a Proxmox host it shows the virtual machine's name instead of just `kvm`.

## How fast is the internet, really?

I wanted an alert when my line is slow, but a speed test is a noisy measurement. A busy test server or one big download in the house and a single test reads half the speed.

The first attempt used the speed-test CLI from Debian's repositories. It only knew servers about 1,500 km away and reported 64 Mbit/s on a 200 Mbit/s line. Ookla's own CLI wants a licence accepted on first run, which I didn't want in an unattended timer. What worked was Cloudflare's speed-test endpoints, the same ones its browser test uses: they answer from the nearest Cloudflare site, a few parallel `curl`s give a believable number, and there's nothing to install.

![Hourly test dots with one dip at 14:00 that the 4-hour median ignores, and an evening of slow tests that pulls the median under the limit and fires the alert](/images/blog/master-caution-panel/speed-median.svg?v=1)

*Illustration. The alert reads the median of the last four hours, not the last test.*

- A systemd timer runs the test hourly from 06:00 to 23:00, about 160 MB each, and writes the result for node_exporter's textfile collector.
- `blackbox_exporter`, a 12 MB container, pings two public resolvers and the router every 15 seconds for latency and packet loss.
- Pinging the router as well tells a broken internet line from a broken LAN: outside down but router up is the ISP; both down is my problem.

![The Internet quality row in Grafana: last download and upload, latency, packet loss, hourly speed tests against the dashed alert limit, ping and loss graphs](/images/blog/master-caution-panel/internet-quality.png?v=1)

*The real Grafana row, a few hours after it went live.*

## Things that bit me

- **Only Cloudflare's own sizes work.** `__down?bytes=25000000` is fine, so is 10 MB. `bytes=15000000` returns HTTP 403. My first speed test "failed" every time for exactly that reason.
- **The bridge can't be scraped.** Node-RED's port sits behind Home Assistant's login, so Prometheus can't read a `/metrics` endpoint from it. Instead the bridge writes a heartbeat into a Home Assistant text helper, a template sensor turns "no heartbeat for 3 minutes" into a problem flag, and Prometheus already scrapes Home Assistant. The COMM light comes on straight from that flag, so even a dead bridge shows on the panel.
- **A restart ate the heartbeat.** During a Home Assistant restart the bridge's write was lost, but the bridge remembered "written a minute ago" and didn't try again. Now it compares against the value Home Assistant actually shows, not its own memory.
- **`initial: off` undoes your state.** The light helpers were declared with `initial: off`, so every Home Assistant restart switched the masters off. Masters and the mute buttons now restore their state, and the bridge corrects anything that drifted.
- **Grafana's "send alerts to external Alertmanager" lives in its database.** It isn't in the provisioning files, and my single sign-on accounts are viewers, so it took a local admin login to flip.
- **Toggling a Node-RED tab moves it.** Disabling a tab through the API moves it to the end of the list, which renumbered every file in my exported flows repo. A full redeploy in the original order put them back.

## Testing it without waking anyone

Every behaviour got tested live, with real alerts posted straight into Alertmanager's API. The trick that made that pleasant: **press SNOOZE first**. The test alerts then light the panel exactly as real ones would, while the phone stays silent, which is the whole point of SNOOZE anyway. The checklist covered warning, critical and info alerts, reset, healing, a maintenance silence, a bridge restart, every button's silence, a silence expiring on its own, and a dead bridge turning COMM on.

## Honest limits

- **When the internet is down, so is my phone.** The notification server is reached over the internet, so the "internet down" alert arrives when the line is back. The panel is the only live signal, which is a good argument for having one.
- **AIR has nothing to say yet.** The old room and rack temperature sensors are gone, so the climate light has no source until I add one.
- **It's still a dashboard.** The physical panel, with real lamps and push buttons, isn't wired yet. Everything it needs is already in Home Assistant.

## What's next

1. **The physical panel**: lamps and buttons on a microcontroller, reading the same helpers, with LAMP TEST and QUIET NIGHT dimming built in.
2. **UniFi data** for device names, access points and Wi-Fi quality, so "new device on the LAN" says *what* it is.
3. **Firewall rule names** instead of tracker numbers in alerts.

Now, when I walk past the wall, one glance answers the only question I actually have: does anything need me? Mostly it doesn't, and the panel is dark. That's the best feature.
