<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Solitude Script: read the knowledge base first

Everything already decided or learned about Solitude content (voice, look, sound, story rules, platform rules, how the
posting system works, past mistakes) is in the database, not in this public repo. Before any Solitude work, run

    node solitude-autopilot/scripts/studio.js read

and keep to it. Afterwards, add what you learned with `studio.js push <file.md>` (the format is at the top of the script).
Nothing from the knowledge base, no unreleased story and no voice recording may be committed here.
