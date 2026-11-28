-- Agent Deck: persistent Ops / Claude / Codex roles (docs/OPS-MENU.md).
-- orbit deck renders project paths and a project-specific cache key, then compiles this applet.
-- Titles are presentation only. Recovery trusts saved identities, never the front window or a title.

on validTabId(tabId)
	if tabId is "" or (count tabId) > 256 then return false
	repeat with c in characters of tabId
		if "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" does not contain (contents of c) then return false
	end repeat
	return true
end validTabId

on emptyRoles()
	return {{"", "", ""}, {"", "", ""}, {"", "", ""}}
end emptyRoles

on splitIdentity(rowText)
	set savedDelimiters to AppleScript's text item delimiters
	set AppleScript's text item delimiters to "|"
	set fields to text items of rowText
	set AppleScript's text item delimiters to savedDelimiters
	return fields
end splitIdentity

on decodeRoleIds(rawState)
	set fields to paragraphs of rawState
	if (count fields) is 1 then
		if my validTabId(rawState) and rawState does not start with "orbit-deck-" then return {{rawState, "", ""}, {"", "", ""}, {"", "", ""}}
		return my emptyRoles()
	end if
	if (count fields) is not 4 then return my emptyRoles()
	if item 1 of fields is not "orbit-deck-v1" then return my emptyRoles()
	set roleIds to {}
	set seenIds to {}
	repeat with rowText in items 2 thru 4 of fields
		set identity to my splitIdentity(contents of rowText)
		if (count identity) is not 3 then return my emptyRoles()
		set tabId to item 1 of identity
		set terminalId to item 2 of identity
		set launchToken to item 3 of identity
		if identity is not {"", "", ""} then
			if not my validTabId(tabId) or not my validTabId(terminalId) then return my emptyRoles()
			if launchToken is not "" and not my validTabId(launchToken) then return my emptyRoles()
			if seenIds contains tabId or seenIds contains terminalId then return my emptyRoles()
			set end of seenIds to tabId
			set end of seenIds to terminalId
		end if
		set end of roleIds to identity
	end repeat
	return roleIds
end decodeRoleIds

-- Pure decision over {window ID, {{tab ID, terminal UUIDs}, ...}} from the Ghostty boundary.
-- A tab ID is a controller address and can be reused; its saved terminal UUID must still belong to it.
on recoveryPlan(roleIds, windowRows)
	set deckWindow to ""
	set liveIds to my emptyRoles()
	repeat with row in windowRows
		repeat with tabRow in item 2 of row
			repeat with i from 1 to 3
				set identity to item i of roleIds
				if item 1 of identity is not "" and item 1 of identity is (item 1 of tabRow) then
					set terminalId to item 2 of identity
					set terminalIds to item 2 of tabRow
					-- Only legacy single-Ops state lacks a terminal UUID; capture it during migration.
					if terminalId is "" and (count terminalIds) > 0 then set terminalId to item 1 of terminalIds
					if terminalId is not "" and terminalIds contains terminalId then
						if deckWindow is not "" and deckWindow is not (item 1 of row) then error "Agent Deck roles are in different windows; bring them into one window and relaunch."
						set deckWindow to item 1 of row
						set item i of liveIds to {item 1 of identity, terminalId, item 3 of identity}
					end if
				end if
			end repeat
		end repeat
	end repeat
	return {deckWindow, liveIds}
end recoveryPlan

-- Keep the existing private temporary directory + atomic rename guarantees. Refuse directory targets,
-- including symlinks to directories: mv must never put the new value inside an unrelated directory.
on saveTabId(stateDir, stateFile, stateText)
	do shell script "sh -c " & quoted form of "umask 077; mkdir -p \"$1\" || exit; test ! -d \"$2\" || exit 1; tmp=$(mktemp -d \"$1/.write.XXXXXX\") || exit; trap 'rm -rf \"$tmp\"' EXIT; printf %s \"$3\" > \"$tmp/value\" && mv -f \"$tmp/value\" \"$2\"" & " orbit-deck " & quoted form of stateDir & " " & quoted form of stateFile & " " & quoted form of stateText
end saveTabId

on saveRoleIds(stateDir, stateFile, roleIds)
	set stateText to "orbit-deck-v1"
	repeat with identity in roleIds
		set stateText to stateText & linefeed & item 1 of identity & "|" & item 2 of identity & "|" & item 3 of identity
	end repeat
	my saveTabId(stateDir, stateFile, stateText)
end saveRoleIds

on tabsIn(windowRows, windowId)
	repeat with row in windowRows
		if item 1 of row is windowId then
			set tabIds to {}
			repeat with tabRow in item 2 of row
				set end of tabIds to item 1 of tabRow
			end repeat
			return tabIds
		end if
	end repeat
	error "Agent Deck window disappeared during recovery; relaunch to retry."
end tabsIn

on tabPosition(tabId, tabIds)
	repeat with i from 1 to count tabIds
		if item i of tabIds is tabId then return i
	end repeat
	error "Agent Deck tab disappeared during recovery; relaunch to retry."
end tabPosition

-- The applet and fixtures run this same orchestration. Only host talks to Ghostty.
on recoverDeck(host, mainDir, wtDir, stateDir, stateFile)
	set rawState to ""
	try
		-- A symlink may point at another project's state; never adopt its identities.
		do shell script "test ! -L " & quoted form of stateFile
		set rawState to read (POSIX file stateFile) as «class utf8»
	end try
	set plan to my recoveryPlan(my decodeRoleIds(rawState), host's snapshot())
	set windowId to item 1 of plan
	set roleIds to item 2 of plan
	set newDeck to windowId is ""
	-- Check persistence before opening anything; an unwritable cache cannot safely journal new tabs.
	my saveRoleIds(stateDir, stateFile, roleIds)
	repeat with i from 1 to 3
		if item 1 of item i of roleIds is "" then
			set created to host's createRole(windowId, i, mainDir, wtDir, stateFile)
			set windowId to item 1 of created
			set item i of roleIds to items 2 thru 4 of created
			-- Journal each successful creation, so a later failure cannot duplicate it on retry.
			my saveRoleIds(stateDir, stateFile, roleIds)
		end if
	end repeat
	my saveRoleIds(stateDir, stateFile, roleIds)
	repeat with i from 1 to 3
		set tabId to item 1 of item i of roleIds
		set currentIds to my tabsIn(host's snapshot(), windowId)
		set tabOffset to i - my tabPosition(tabId, currentIds)
		if tabOffset is not 0 then
			-- macOS move_tab operates on tabGroup.selectedWindow, even with a target terminal.
			host's selectRole(windowId, tabId)
			host's moveRole(windowId, tabId, tabOffset)
		end if
	end repeat
	set currentIds to my tabsIn(host's snapshot(), windowId)
	repeat with i from 1 to 3
		if item i of currentIds is not (item 1 of item i of roleIds) then error "Agent Deck could not restore role tab order."
	end repeat
	host's selectHome(windowId, item 1 of item 1 of roleIds, newDeck)
end recoverDeck

-- Ghostty process boundary. Re-resolve by stable ID after every creation/reorder.
script ghosttyHost
	on snapshot()
		set rows to {}
		tell application "Ghostty"
			repeat with w in windows
				set tabRows to {}
				repeat with t in tabs of w
					set end of tabRows to {id of t, id of every terminal of t}
				end repeat
				set end of rows to {id of w, tabRows}
			end repeat
		end tell
		return rows
	end snapshot

	on createRole(windowId, roleIndex, mainDir, wtDir, stateFile)
		set roleName to item roleIndex of {"ops", "claude", "codex"}
		set viewCommand to item roleIndex of {"ops", "claude agents", "wt"}
		set workingDir to mainDir
		if roleIndex is 3 then set workingDir to wtDir
		set launchToken to do shell script "/usr/bin/uuidgen"
		tell application "Ghostty"
			set config to {initial working directory:workingDir, environment variables:{"AGENT_ROLE=" & roleName, "AGENT_RUN=" & viewCommand, "AGENT_DECK_ROLE=" & roleName, "AGENT_DECK_STATE_FILE=" & stateFile, "AGENT_DECK_TOKEN=" & launchToken, "AGENT_TERM_FILE=", "AGENT_INPUT=", "AGENT_LABEL="}}
			if windowId is "" then
				set w to new window with configuration config
				set t to tab 1 of w
			else
				set w to first window whose id is windowId
				set t to new tab in w with configuration config
			end if
			return {id of w, id of t, id of focused terminal of t, launchToken}
		end tell
	end createRole

	on selectRole(windowId, tabId)
		tell application "Ghostty"
			set w to first window whose id is windowId
			select tab (first tab of w whose id is tabId)
		end tell
	end selectRole

	on moveRole(windowId, tabId, tabOffset)
		tell application "Ghostty"
			set w to first window whose id is windowId
			set t to first tab of w whose id is tabId
			-- https://ghostty.org/docs/config/keybind/reference#move_tab (relative, wraps at ends).
			if not (perform action ("move_tab:" & tabOffset) on focused terminal of t) then error "Ghostty refused to reorder an Agent Deck tab."
		end tell
	end moveRole

	on selectHome(windowId, opsId, newDeck)
		tell application "Ghostty"
			set w to first window whose id is windowId
			set t to first tab of w whose id is opsId
			activate window w
			if newDeck then
				delay 0.8
				perform action "toggle_maximize" on focused terminal of t
				delay 0.3
			end if
			select tab t
		end tell
	end selectHome
end script

on run
	set mainDir to "__ORBIT_MAIN__"
	set wtDir to "__ORBIT_WT__"
	set stateDir to (POSIX path of (path to home folder)) & "Library/Caches/orbit/decks/"
	set stateFile to stateDir & "__ORBIT_DECK_KEY__"
	tell application "Ghostty" to activate
	my recoverDeck(ghosttyHost, mainDir, wtDir, stateDir, stateFile)
end run
