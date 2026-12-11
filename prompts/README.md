# Assessment chat history

The applicant chose to keep the Codex chat private during development. This file records the outstanding handoff. The assessment requires the complete history of every AI session used for the work.

Before submitting privately, place the original, complete user-visible chat export in this folder, in the format the tool supplies. If the tool provides no export, use the assessment's fallback and paste a complete copy of the conversation into a file named for the tool. The brief allows redaction of credentials, personal information and local file paths. Include any additional sessions used later.

Review the files you will share, commit the history, and regenerate the Git bundle. Use your full name in the final filename.

```sh
git add prompts/
git commit -m "docs: include complete assessment chat history"
git bundle create "../Your-Full-Name.bundle" --all
git bundle verify "../Your-Full-Name.bundle"
```

Add the AI co-author trailer if the new commit is AI-assisted. The build bundle supplied alongside this project predates the addition of the transcript.
