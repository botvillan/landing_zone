// Edit this file to make the site yours.
export const site = {
  name: 'Samuel Aravinth',
  initials: 'SA',
  // Put a square photo in /public and set e.g. photo: 'photo.jpg'. Leave empty to show initials.
  photo: '',
  description: 'Data engineering, automation and homelab notes by Samuel Aravinth.',
  // ---- Home page. Check these against your CV. ----
  role: 'Data Engineer',
  years: 15,
  // Words wrapped in *stars* are set in the italic serif.
  headline: 'Fifteen years of moving *data* to where it *matters*.',
  summary: 'I design and build the pipelines and lakehouse platforms that analytics, reporting and AI depend on, on Databricks and AWS.',
  // Lights up word by word as you scroll past it.
  manifesto: "I take data from wherever it lives and get it to where it's useful, ideally without anyone noticing it moved. From SAS and on-prem warehouses to the cloud lakehouse, I still care most about the quiet parts: correctness, lineage, and pipelines that never wake anyone at 3am.",
  // The scrolling timeline. Add your roles and employers here.
  journey: [
    { year: '2011', title: 'Started in data', text: 'SQL, reporting, and the first of many ETL jobs.' },
    { year: '2014', title: 'Base SAS certified', text: 'Statistical programming and data management in SAS.' },
    { year: '2022', title: 'Certified ScrumMaster', text: 'Leading how data work gets delivered, not just doing it.' },
    { year: '2023', title: 'AWS Solutions Architect', text: 'Designing data platforms for the cloud.' },
    { year: '2026', title: 'Databricks, four times', text: 'Data Engineer Professional and Associate, Data Analyst, Generative AI Engineer.' },
    { year: 'Now', title: 'Lakehouse and AI', text: 'Governed lakehouse platforms, and the AI features built on top of them.' },
  ],
  capabilities: [
    { title: 'Lakehouse engineering', text: 'Medallion pipelines, batch and streaming, governed end to end.', tools: 'Databricks · Spark · Delta Lake · Unity Catalog' },
    { title: 'Cloud data platforms', text: 'Architecture that is secure, cost-aware and boring to run.', tools: 'AWS' },
    { title: 'Data quality and reliability', text: 'Tests, lineage, monitoring and alerts, so pipelines fail loudly and recover quietly.', tools: 'Grafana · Prometheus · Alerting' },
    { title: 'Automation and delivery', text: 'If it has to be done twice, it is automated, versioned and reviewed.', tools: 'Git · CI/CD · Docker · Ansible · Scrum' },
    { title: 'Analytics and AI', text: 'From statistical programming to LLM apps on the lakehouse.', tools: 'Python · SQL · SAS · Generative AI' },
  ],
  // Shown as tags on the About page.
  skills: ['Data Engineering', 'Automation', 'Homelabbing'],
  // One of these appears in the footer of every page.
  quotes: [
    'Data is just a pipeline away from being useful.',
    'Automate the boring stuff, then automate the automation.',
    'It works on my homelab.',
    'Every cron job is a promise to my future self.',
    'Idempotent by design, chaotic by nature.',
  ],
  about: [
    "I'm Samuel, a data engineer. I like taking data from wherever it lives and getting it to where it's useful, ideally without anyone noticing it moved.",
    "If I have to do something twice, I automate it. If I want to break something safely, I build it in my homelab first: containers, dashboards and far too many YAML files.",
    "This site is where I write up what I build, what broke along the way, and what I'd do differently next time.",
  ],
  email: '', // Leave empty to hide it.
  links: [{ label: 'GitHub', href: 'https://github.com/botvillan' }],
};
