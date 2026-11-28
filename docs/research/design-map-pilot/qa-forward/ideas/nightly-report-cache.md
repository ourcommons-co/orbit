# Idea: a nightly report cache behind the dashboard

The management dashboard runs six heavy queries on every page load and takes twenty seconds on a busy morning.
I want a nightly job that computes the six results at 02:00 and writes them to a cache folder as JSON; the
dashboard reads the cached files and shows "as of 02:00" in the corner. If a file is missing the dashboard falls
back to the live query. The job and the dashboard are deployed on the same server and share the folder. Later we
may let an admin press "refresh now", which runs the job on demand while the dashboard keeps serving.
