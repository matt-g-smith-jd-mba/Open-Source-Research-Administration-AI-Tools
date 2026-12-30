# Publishing the template (owner, once per release)

These steps are for the template's owner. Institutions never do this: they copy the
finished template and use Data Hub › Set up.

## Before you start

1. Push this folder to GitHub first. The template loads its sample data from
   `sample-data/` in the public repository, so the files must be there:
   `https://raw.githubusercontent.com/matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools/main/SA-1019-V1-Research-Administration-Data-Hub/sample-data/`
2. Run `npm test` (and `npm run verify` for the full formula check) and make sure both pass.

## The Statuses template

`python3 tools/make_example_files.py` writes the example exports in `templates/`. If you change them, load the set and update the totals in `templates/README.md`.

`python3 tools/make_statuses_template.py` writes `templates/Statuses template.xlsx` and the matching rows that the sample data uses. Run it before `make_sample_data.py` if you change the example statuses.

## Update the published template in place (keeps its link)

1. Open the template Sheet, then **Extensions › Apps Script**. Replace the contents of every file with the same-named file
   from `dist/google/`, and save.
2. Choose the function **rebuildTemplate** and **Run**. It deletes every tab and builds them again with the sample data from
   GitHub. It refuses to run in a workbook that has loaded real data.
3. In the Sheet, wait until **Data Hub › Load status** says no load is in progress, then do the checks in steps 6 and 7 below.

## Build a template from nothing

1. In Google Drive (owner account), create a blank Google Sheet named **Research Administration Data Hub (template)**.
2. Open **Extensions › Apps Script**. Delete the starter `Code.gs`.
3. Add every file from `dist/google/`, with the same names:
   `Engine.gs`, `SheetIO.gs`, `Setup.gs`, `Menu.gs`, `Dashboard.gs`, `Update.gs`, `SetupPanel.html` and
   `DashboardPage.html`. In Project Settings, tick **Show "appsscript.json" manifest file in editor**
   and replace its contents with `dist/google/appsscript.json`.
   *Or, with [clasp](https://github.com/google/clasp):* `clasp clone <script id> --rootDir dist/google`, then `clasp push`.
4. In the Apps Script editor, choose the function **buildTemplate** and **Run**. Allow the permissions.
5. Back in the Sheet, open **Data Hub › Load status** until it says no load is in progress (a few minutes for the sample).
6. Check: every tab is there, **Checks** shows PASS, **Start Here** says the copy holds sample data.
7. Before sharing: no morning refresh is on (Set up › Schedule off), the **Log** tab holds only the header row, Settings
   has the neutral sample branding, **AI copy file** is blank, and there is no AI copy file next to the template.

## Share it

1. **Share › General access › Anyone with the link › Viewer.**
2. Copy the link and change the ending from `/edit…` to `/copy`. That is the link people use; Google asks them to
   make a copy, with the code inside.
3. Put the `/copy` link in the repository README and the release notes.

## A new release

1. Bump `Engine.VERSION` in `src/engine/00_core.js` and `version` in `package.json`.
2. Run `node tools/build.js` (this also writes `dist/google/release.json`, the file list with checksums that
   **Data Hub › Install update** downloads), `node tools/make_guides.js`, `npm test`, `npm run test-skill`,
   `npm run verify-pages` and `npm run verify-custom`.
3. Push, then create a GitHub release whose tag is **`data-hub-v<version>`** (for example `data-hub-v1.0.1`). The
   prefix matters: this repository holds several tools, and the Data Hub only looks at releases tagged `data-hub-v…`.
   Attach `data-hub-assistant.zip` (zip `skill/data-hub-assistant`, leaving out the .zip and .skill files inside it), and copy it into that folder as both `data-hub-assistant.zip` and `data-hub-assistant.skill`. The notes should say what changed; institutions
   install it with **Data Hub › Install update…**, or by hand as the setup guide's section 11 describes.
4. Rebuild the template (steps above) so new copies start on the new version.
