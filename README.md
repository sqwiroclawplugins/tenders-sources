# tenders-sources

A SqwiroClaw plugin for the tenders desk. It lets an agent see two things, and change nothing:

- **`sources`**: the tender sources (name, id and web address) of the countries the owner opened for tenders. The agent reads those pages
  with SqwiroClaw's browser tool; this plugin never fetches a page.
- **`list`**: the tender opportunities recorded so far, newest first (at most 50), one line each: id, stage, title, buyer, deadline.
  It can be limited to one stage: found, judged, preparing, submitted, won or lost.

Recording, judging and moving an opportunity is not here: that is a second plugin.

## Install it in SqwiroClaw

Ask your agent to find it (`plugin_search`, "tenders") and install it (`plugin_install`). You get one approval card that shows its
tools, what it may read, the release tag and Bernard's release approval line. Approve it and it is on. Only a released version installs.

## What it needs

- **Permission to read the office** (store scope `office:read`): your opened countries and their sources, and the opportunities. It reads
  what the tenders agent may already read, and writes nothing.
- It works for the tenders agent only: SqwiroClaw refuses it to any other agent.
- No network address, no shared folder and no secret. Nothing is set up: which countries are open, and each country's sources, are
  SqwiroClaw's own settings (Settings, Office), never this plugin's.

## What it will not do

- Fetch a web page, reach the internet or any other host.
- Record, change or delete an opportunity or a grant. Grants never appear in its list.
- Read tasks, notes, knowledge or anything else of yours.

## An example

Ask the tenders agent: "What is open this week?" It calls `tenders-sources.sources` to learn where to look, reads those pages, and
calls `tenders-sources.list` with `stage: "found"` to see what is already recorded:

```
o3 · found · Water pumps for district clinics · County Health Dept · 2030-01-15T10:00:00Z
```

## Supported platforms

mac (its tests ran on a Mac). Plugins in a business's cell are a later version, once this has run there.

## Version 0.1.0, not yet released

The `office:read` scope is being added to SqwiroClaw (card AIA-217, shapes settled). Until it is in SqwiroClaw, this plugin cannot be installed or released.
