# Idea: two background workers sharing one scratch folder

Our import pipeline has one worker that downloads files into a scratch folder, converts them, uploads the result
and deletes the scratch files. Imports are queuing up, so I want to run a second identical worker on the same
machine. Both read the job queue, take the next job, and use the scratch folder. A job is marked done when its
upload finishes; if a worker crashes mid-job the job stays "in progress" until an operator resets it. We will
add a small health page that lists which worker is on which job by reading the scratch folder.
