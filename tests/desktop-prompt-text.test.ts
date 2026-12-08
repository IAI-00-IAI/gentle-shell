// The composer showed `pi:cpi:fc pi:/fc` (reported by the owner: "that shows up as if it were the
// cursor"). It IS a cursor: Pi's TUI draws the empty prompt's caret with APC markers
// (`\x1b_pi:c\x07` opens, `\x1b_pi:fc\x07 \x1b_pi:/fc\x07` is the fake cursor), the host hands the
// text back as it got it, and the mod painted the envelope's payload as literal characters.
//
// A control sequence is control data, never text, and it has no textual stand-in: it is deleted at
// the edge where terminal bytes become something a person reads. Same class as the native-review
// diagnostics, which named their sequences "[REDACTED CONTROL]" instead of removing them.
//
// Every case below is a shape the TUI actually emits, not one invented to please this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPromptText, hadControlData } from "../herdr/mods/gentle-chat/prompt-text.js";

const CURSOR = '\x1b_pi:c\x07\x1b_pi:fc\x07 \x1b_pi:/fc\x07';

test('el bug: el cursor vacío del TUI no llega al composer', () => {
  assert.equal(cleanPromptText(CURSOR), ' ');
  // y sin el ESC/BEL, que es como se veía: pi:cpi:fc pi:/fc
  assert.equal(hadControlData(CURSOR), true);
});

test('texto normal pasa intacto', () => {
  assert.equal(cleanPromptText('Hola Ricardo'), 'Hola Ricardo');
  assert.equal(hadControlData('Hola Ricardo'), false);
});

test('colores CSI se borran, el texto queda', () => {
  assert.equal(cleanPromptText('\x1b[31mrojo\x1b[0m y texto'), 'rojo y texto');
});

test('OSC con payload se borra entero (título de ventana)', () => {
  assert.equal(cleanPromptText('\x1b]0;título\x07texto'), 'texto');
});

test('dos APC se borran y lo que va ENTRE ellos es texto, y sobrevive', () => {
  // My first expectation here was wrong and the test caught it: `payload` sits between two
  // complete APC strings, so it is ordinary text. Only each envelope goes.
  assert.equal(cleanPromptText('antes\x1b_pi:c\x07payload\x1b_pi:/fc\x07después'), 'antespayloaddespués');
});

test('un APC cuyo payload ES el nombre del marcador desaparece entero', () => {
  // This is the real shape: the payload of the APC is `pi:c`, inside the envelope.
  assert.equal(cleanPromptText('a\x1b_pi:c\x07b'), 'ab');
});

test('salto de línea y tabulador sobreviven, que son maquetación', () => {
  assert.equal(cleanPromptText('uno\ndos\ttres'), 'uno\ndos\ttres');
});

test('DCS terminado por ST se borra', () => {
  assert.equal(cleanPromptText('a\x1bP1;2|payload\x1b\\b'), 'ab');
});

test('un ESC truncado no deja basura', () => {
  assert.equal(cleanPromptText('texto\x1b'), 'texto');
});

test('no-string devuelve cadena vacía, no "undefined"', () => {
  assert.equal(cleanPromptText(undefined), '');
  assert.equal(cleanPromptText(null), '');
  assert.equal(cleanPromptText(42), '');
});
