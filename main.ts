// One Egg, One Legendary Breakfast — make.fun bounty entry.
//
// The entry is one picture of a finished breakfast dish built around a
// single egg and ingredients already in the kitchen: an egg-in-a-hole —
// one golden fried egg set into a round hole cut in a slice of toasted
// sourdough — fanned with avocado slices and halved cherry tomatoes,
// scattered with chopped chives and flaky salt, on a white ceramic
// plate in warm morning light. This program writes that picture to
// /output/entry.png, where a sealed scorer checks it is a whole PNG or
// JPEG, at most 1 MiB and 1024 by 1024 pixels, and an AI judge compares
// it pairwise against the other entries, weighing how much the plate
// makes a viewer want to eat it, how resourcefully one egg is stretched
// by plain kitchen ingredients, how strong and memorable the idea is,
// and how well the food is plated, lit and shot.
//
// The picture itself ships in this repository as dish.jpg (1024 by
// 1024, JPEG); the program copies it to the output path unchanged.

import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The picture, beside this file in the repository.
const SOURCE = join(dirname(fileURLToPath(import.meta.url)), "dish.jpg");

// The gate: /output/entry.png must be a whole PNG or JPEG of at most
// 1 MiB (1,048,576 bytes) and 1024 by 1024 pixels. Only a valid entry
// goes before the judge; an invalid one is listed with 0 and no rate,
// and takes no prize. Refuse to write anything that would fail the
// gate instead of shipping it.
const MAX_BYTES = 1048576;
const MAX_SIDE = 1024;

// Walk the JPEG markers to the start-of-frame segment and read the
// height and width it stores.
function jpegDimensions(bytes: Buffer): [number, number] | null {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    const len = bytes.readUInt16BE(i + 2);
    if (len < 2) return null;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
    }
    i += 2 + len;
  }
  return null;
}

function validate(bytes: Buffer): void {
  if (bytes.length > MAX_BYTES) {
    throw new Error(`Image must be at most 1 MiB, got ${bytes.length} bytes.`);
  }
  // JPEG magic: FF D8 FF. PNG magic: 89 50 4E 47 0D 0A 1A 0A.
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  if (!isJpeg && !isPng) {
    throw new Error("Image must be a whole PNG or JPEG file.");
  }
  // A file can be small and still wider than the gate allows, so read
  // the dimensions out of the image itself — the JPEG start-of-frame
  // marker, or the PNG IHDR chunk — and refuse anything over 1024 on
  // a side.
  let dims: [number, number] | null = null;
  if (isJpeg) dims = jpegDimensions(bytes);
  if (isPng) dims = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  // A file whose dimensions cannot be read at all is truncated or
  // corrupt, not a whole image: refuse it rather than guessing it
  // passes. A zero side is not a picture either.
  if (dims === null) {
    throw new Error("Image dimensions could not be read; the file is not a whole PNG or JPEG.");
  }
  if (dims[0] <= 0 || dims[1] <= 0) {
    throw new Error(`Image dimensions must be positive, got ${dims[0]} by ${dims[1]}.`);
  }
  if (dims[0] > MAX_SIDE || dims[1] > MAX_SIDE) {
    throw new Error(`Image must be at most 1024 by 1024, got ${dims[0]} by ${dims[1]}.`);
  }
}

// The grader runs this in a sandbox where /output exists. MAKEFUN_OUTPUT
// only exists so the entry can be tested locally without that sandbox.
const OUTPUT_PATH = process.env.MAKEFUN_OUTPUT ?? "/output/entry.png";

function main(): void {
  const bytes = readFileSync(SOURCE);
  validate(bytes);
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  copyFileSync(SOURCE, OUTPUT_PATH);
  // Re-check what actually landed: the written file must be the same
  // bytes, still inside the gate, before the run counts as a success.
  const writtenBytes = readFileSync(OUTPUT_PATH);
  if (!writtenBytes.equals(bytes)) {
    throw new Error("Output does not match the validated source image.");
  }
  validate(writtenBytes);
  const written = statSync(OUTPUT_PATH).size;
  console.log(`Wrote ${written} bytes to ${OUTPUT_PATH}`);
}

main();
