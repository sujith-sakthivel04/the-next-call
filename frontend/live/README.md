# The recorded live run

The screen's "Recorded live run" source reads the backend API on port 8011, through the Vite
proxy at `/api`. The API runs on a copy of the app database, `nextcall_ui`, with no Meko or
Gemini key. Approve, recheck and reset are blocked. Only the memory switches write, to the copy.

`serve_api.py` runs the backend of this same checkout. Starting it adds this version's tables to the
copy (migration 004), so it must never run on `nextcall` itself, and it refuses to. The backend accepts
changes only with a reviewer's token: the server makes one up at each start and adds it to the switch
requests, so there is no token to set and none in the browser. That is safe only because it listens on
this computer alone. A public version needs real sign-in.

PowerShell, from this repository's `frontend` folder:

```powershell
docker start nextcall-db-1
```

In a second window, leave the API running. Use a Python that has `backend/requirements.txt` installed:

```powershell
python live\serve_api.py
```

Then the screen:

```powershell
npm run dev
```

Open the address Vite prints and choose "Recorded live run". "Questions" in the top bar shows how each
question the bank asks has done, and "Decisions" replays what the agents saved. The sample data has no such
records, so both pages say so there.

To make a fresh copy (never write to `nextcall` itself), first stop the API, then:

```powershell
docker exec nextcall-db-1 psql -U nextcall -d postgres -c "DROP DATABASE nextcall_ui" -c "CREATE DATABASE nextcall_ui TEMPLATE nextcall"
```
