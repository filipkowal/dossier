# Fix round

You already upgraded the dependencies on this branch (your changes are committed). The
workflow's checks and/or the independent review found problems; they are below. This is
the only fix round: afterwards the result goes to `testing` only if every check passes
and the reviewer approves, otherwise a person takes over.

Fix the real problems with the smallest change that does it. The rules from the playbook
still apply. If a problem can't be fixed within the rules, revert that package (and any
code you changed for it) to the version on `testing` and list it under "Held back".

For each review point you disagree with, don't change the code; instead add a line under
a new "## Review responses" section of `.upgrade/report.md` saying why.

Update `.upgrade/report.md` so it describes the final state of the branch.
