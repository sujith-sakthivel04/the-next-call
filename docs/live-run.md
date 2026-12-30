# A live run you approve on the screen

It needs both keys in `.env`, room for four new datapacks in Meko, and Postgres. It uses a **new database**, so
no saved run is touched. `story.py` refuses a database that is already there, and one that holds an older run.

    export DATABASE_URL=postgresql://nextcall:nextcall_local_dev@127.0.0.1:5433/nextcall_clean
    cd frontend && npm ci && npm run build && cd ..
    python backend/story.py --new-database --stop-at-draft      # loads the cases, drafts the lesson, stops
    python backend/live_server.py --name "Your Name"            # open http://localhost:8090/app/

Hold **Approve lesson** on the screen. The lesson goes to Meko and the open cases are reviewed again with Meko and
Gemini. Then stop the server with Ctrl+C and run:

    python backend/story.py --finish

That repeats only what failed, saves what Meko says about its searches, and prints the result. Meko's count can lag,
so running it again some minutes later may show more. Windows: set the address with `$env:DATABASE_URL = "..."`.

- Meko's Free plan allows ten datapacks created in total, and its docs say that deleting one does not free its place. If
  none are left, empty four old ones and save them with `backend/use_datapacks.py`.
- The name you give is saved with the approval, and is public if the run goes into the demo.
- The live server listens on this computer only. It allows reading, the memory switches and the approval.
- If the first command stops halfway, run it again with `--resume` in place of `--new-database`. That works once the
  open cases were loaded, and the run is then a resumed one, not a clean one.
- Whatever Daniel's result is, it is shown as it came out.

To see that Meko still holds what the bank recorded, run `python backend/checks/memory_check.py` with `DATABASE_URL` set to
the run's database. It only reads: about 100 `memory_get_by_id` calls, no searches and no Gemini.
