<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Solitude Script: read the knowledge base first

Everything already decided or learned about Solitude content (voice, look, sound, story rules, platform rules, how the
posting system works, past mistakes) is in the database, not in this public repo. Before any Solitude work, run

    node solitude-autopilot/scripts/studio.js read start

then `read <area>` for the work at hand only (brand, voice, look, sound, story, film, platform, posting, how-to, later),
and keep to it. Afterwards, add what you learned with `studio.js push <file.md>` (the format is at the top of the script).
Nothing from the knowledge base, no unreleased story and no voice recording may be committed here.

# Solitude Script: spend tokens only where thinking is needed

Kennedy pays for every token. Quality stays professional; the routine around it is done by scripts, not by a model.

- Story films: `python3 solitude-autopilot/scripts/film.py brief | voice | new | hits | cues | look | fig | moves | levels | test | strip | finish | save`
  (the top of the file explains each). Start a chapter with `brief`, never by reading the files. `test` and `strip` find the
  faults in two minutes, before `finish` does the sound, the long rendering, every quality check and the joining.
- Quote and voice Reels: the other scripts in `solitude-autopilot/scripts`; posting runs by itself in Supabase.
- "Is everything still there, does it keep running?": `node solitude-autopilot/scripts/check-queue.js`, one short report on waiting, held and posted Reels and the timers.
- Start a long job once in the background, and read its report when it is done. Never ask in between how far it is.
- Work only on what a report marks with `!!`. Never skip its checks: they are the quality standard.
- One sheet of pictures instead of many single ones, one script instead of many commands, short replies.
- Done the same thing by hand twice, or learned a new check? Put it into the script in the same session and commit it.
