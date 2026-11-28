-- Agent Deck: opens Ghostty maximized in the agent layout (docs/OPS-MENU.md)
-- Lives in Orbit at ops/. `orbit deck` compiles it to ~/Applications/Agent Deck.app for the default project
-- (the first in ~/.config/orbit/projects), filling in <research> and <research>, and rebuilds it when
-- this file or the project changes (install.sh runs it).
--
--   ⌘1  🟢 Ops      `ops` menu on the main checkout (clean up, pull, dispatch, map); ⌘⇧D adds a pane for a dev server
--   ⌘2  🟠 Claude   `claude agents`: every Claude session (dispatch, peek, attach)
--   ⌘3  🟣 Codex    opens the `wt` worktree picker; picking one pre-types `codex`; ⌘9 = last tab
--   `task` (any shell): pick a backlog task, then dispatch Claude in the background or open it for Codex
--   Task selections carry the full task brief, including in the Codex picker; ordinary worktrees pre-type bare codex.
--
-- AGENT_ROLE tints each pane; AGENT_INPUT is pre-typed and AGENT_RUN run at the first prompt (see ops/agents.zsh); wt/claude/codex then
-- retitle the tab with the task id. The saved Ops tab id identifies this project's deck independently of titles.

on matchingTabId(storedId, tabIds)
	if storedId is not "" and tabIds contains storedId then return storedId
	return ""
end matchingTabId

on saveTabId(stateDir, stateFile, opsId)
	do shell script "sh -c " & quoted form of "umask 077; mkdir -p \"$1\" || exit; tmp=$(mktemp -d \"$1/.write.XXXXXX\") || exit; trap 'rm -rf \"$tmp\"' EXIT; printf %s \"$3\" > \"$tmp/value\" && mv -f \"$tmp/value\" \"$2\"" & " orbit-deck " & quoted form of stateDir & " " & quoted form of stateFile & " " & quoted form of opsId
end saveTabId

on run
	set mainDir to "<research>"
	set wtDir to "<research>"
	set stateDir to "<research>/deck/"
	set stateFile to stateDir & "scratch"
	set storedId to ""
	try
		set storedId to read (POSIX file stateFile) as «class utf8»
	end try

	tell application "Ghostty"
		activate
		repeat with existingWindow in windows
			set tabIds to id of every tab of existingWindow
			set matchedId to my matchingTabId(storedId, tabIds)
			if matchedId is not "" then
				repeat with existingTab in tabs of existingWindow
					if id of existingTab is matchedId then
						activate window existingWindow
						select tab existingTab
						return
					end if
				end repeat
			end if
		end repeat

		set w to new window with configuration {initial working directory:mainDir, environment variables:{"AGENT_ROLE=ops", "AGENT_RUN=true"}}
		set t1 to tab 1 of w
		set opsId to id of t1
		perform action "set_tab_title:🟢 Ops" on focused terminal of t1

		set t2 to new tab in w with configuration {initial working directory:mainDir, environment variables:{"AGENT_ROLE=claude", "AGENT_RUN=true"}}
		perform action "set_tab_title:🟠 Claude" on focused terminal of t2

		set t3 to new tab in w with configuration {initial working directory:wtDir, environment variables:{"AGENT_ROLE=codex", "AGENT_RUN=true"}}
		perform action "set_tab_title:🟣 Codex" on focused terminal of t3

		select tab t1
		-- Save only the stable Ops tab id; never close unrelated windows.
		my saveTabId(stateDir, stateFile, opsId)
		-- Fill the screen (maximize, not native fullscreen) once the window has settled.
		delay 0.8
		activate window w
		perform action "toggle_maximize" on focused terminal of t1
		-- Land on Ops last: maximizing re-activates the most recently created tab.
		delay 0.3
		select tab t1
		perform action "goto_tab:1" on focused terminal of t1
	end tell
end run
