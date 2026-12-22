package main

import "unicode/utf8"

// utf8Chunker cuts a byte stream into strings without splitting characters.
type utf8Chunker struct{ rest []byte }

func (c *utf8Chunker) push(b []byte) string {
	data := append(c.rest, b...)
	cut := len(data)
	for i := 1; i < utf8.UTFMax && i <= len(data); i++ {
		tail := data[len(data)-i:]
		if !utf8.RuneStart(tail[0]) {
			continue
		}
		if !utf8.FullRune(tail) {
			cut = len(data) - i
		}
		break
	}
	c.rest = append([]byte(nil), data[cut:]...)
	return string(data[:cut])
}

// flush returns the incomplete remainder at the end of the stream.
func (c *utf8Chunker) flush() string {
	s := string(c.rest)
	c.rest = nil
	return s
}
