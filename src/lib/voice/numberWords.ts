const ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

// Replaces spelled-out numbers ("three", "twenty five") with digits so the
// regex-based grammar in the parser only has to deal with numerals.
export function normalizeNumberWords(text: string): string {
  const words = text.split(/\s+/);
  const output: string[] = [];
  let i = 0;
  while (i < words.length) {
    const word = words[i].toLowerCase().replace(/[^a-z]/g, "");
    if (TENS[word] !== undefined) {
      const next = words[i + 1]?.toLowerCase().replace(/[^a-z]/g, "");
      if (next && ONES[next] !== undefined && ONES[next] < 10) {
        output.push(String(TENS[word] + ONES[next]));
        i += 2;
        continue;
      }
      output.push(String(TENS[word]));
      i += 1;
      continue;
    }
    if (ONES[word] !== undefined) {
      output.push(String(ONES[word]));
      i += 1;
      continue;
    }
    output.push(words[i]);
    i += 1;
  }
  return output.join(" ");
}
