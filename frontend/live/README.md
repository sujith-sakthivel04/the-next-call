# The recorded live run

The screen's "Recorded live run" source reads the backend API on port 8011, through the Vite
proxy at `/api`. The API runs on a copy of the app database, `nextcall_ui`, with no Meko or
Gemini key. Approve, recheck and reset are blocked. Only the memory switches write, to the copy.

PowerShell, from this repository's `frontend` folder:

```powershell
docker start nextcall-db-1
```

In a second window, leave the API running:

```powershell
C:\Users\sujit\Documents\TheNextCall-app\.venv\Scripts\python.exe live\serve_api.py
```

Then the screen:

```powershell
npm run dev
```

Open the address Vite prints and choose "Recorded live run".

To make a fresh copy (never write to `nextcall` itself), first stop the API, then:

```powershell
docker exec nextcall-db-1 psql -U nextcall -d postgres -c "DROP DATABASE nextcall_ui" -c "CREATE DATABASE nextcall_ui TEMPLATE nextcall"
```
