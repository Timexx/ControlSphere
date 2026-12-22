package main

import "strings"

// isPowerCommand reports whether a command shuts down or restarts the
// machine. Only the first word of each part counts, so that
// `cat /var/run/reboot-required` is an ordinary command.
func isPowerCommand(command string) bool {
	for _, words := range splitCommands(command) {
		if isPowerWords(words) {
			return true
		}
	}
	return false
}

func isPowerWords(words []string) bool {
	for len(words) > 0 {
		first := words[0]
		if first == "sudo" || first == "doas" || first == "nohup" || first == "exec" || first == "command" {
			words = words[1:]
			for len(words) > 0 && strings.HasPrefix(words[0], "-") {
				words = words[1:]
			}
			continue
		}
		if i := strings.Index(first, "="); i > 0 && !strings.ContainsAny(first[:i], "/-.") { // VAR=value
			words = words[1:]
			continue
		}
		break
	}
	if len(words) == 0 {
		return false
	}
	name := strings.ToLower(words[0])
	if i := strings.LastIndexAny(name, `/\`); i >= 0 {
		name = name[i+1:]
	}
	name = strings.TrimSuffix(name, ".exe")
	arg := ""
	for _, w := range words[1:] {
		w = strings.ToLower(w)
		if name == "shutdown" && (w == "-c" || w == "/a" || w == "-a") {
			return false // cancels a scheduled shutdown
		}
		if arg == "" && !strings.HasPrefix(w, "-") {
			arg = w
		}
	}
	switch name {
	case "reboot", "shutdown", "poweroff", "halt", "restart-computer", "stop-computer":
		return true
	case "init", "telinit":
		return arg == "0" || arg == "6"
	case "systemctl":
		return arg == "reboot" || arg == "poweroff" || arg == "halt" || arg == "kexec"
	}
	return false
}

// splitCommands cuts a shell line into its commands and their words. Quotes
// are honoured; this is enough to find the command names.
func splitCommands(line string) [][]string {
	var all [][]string
	var words []string
	var word strings.Builder
	inWord := false
	quote := rune(0)
	endWord := func() {
		if inWord {
			words = append(words, word.String())
		}
		word.Reset()
		inWord = false
	}
	endCommand := func() {
		endWord()
		if len(words) > 0 {
			all = append(all, words)
		}
		words = nil
	}
	for _, r := range line {
		switch {
		case quote != 0:
			if r == quote {
				quote = 0
			} else {
				word.WriteRune(r)
			}
		case r == '\'' || r == '"':
			quote, inWord = r, true
		case r == ' ' || r == '\t' || r == '\r':
			endWord()
		case strings.ContainsRune(";&|\n(){}`", r):
			endCommand()
		default:
			word.WriteRune(r)
			inWord = true
		}
	}
	endCommand()
	return all
}
