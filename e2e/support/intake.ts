/**
 * The button that opens the paste field. It is one button with two names: on
 * the empty first screen it speaks to somebody who came without a file, and in
 * the strip over a buffer that already holds a document it says only what it
 * does. A test that reaches it in either state asks for either name.
 */
export const PASTE_BUTTON = /^(No file\? Paste your text|Paste text)$/;
