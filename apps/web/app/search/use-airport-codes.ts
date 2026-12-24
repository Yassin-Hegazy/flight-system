import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { airportsLike, labelledCode, pickAirport } from '@/lib/airports';
import { formText } from '@/lib/api';

type Answer = { code: string } | { problem: string };

async function codeOf(client: QueryClient, text: string): Promise<Answer> {
  const code = labelledCode(text);
  if (code) return { code };
  try {
    const found = await client.fetchQuery(airportsLike(text));
    const airport = pickAirport(text, found);
    if (airport) return { code: airport.code };
    return {
      problem: found.length
        ? `“${text}” fits more than one place. Choose yours from the list.`
        : `We cannot find “${text}”. Check the spelling, or try a bigger city nearby.`,
    };
  } catch {
    // The airports cannot be looked up, but the search itself may still answer.
    return /^[a-z]{3}$/i.test(text)
      ? { code: text.toUpperCase() }
      : { problem: 'We cannot look up cities right now. Try again, or type a code such as CAI.' };
  }
}

/**
 * Reads the airport fields of a submitted form as codes, looking up what was typed and not chosen.
 * `missing` names the fields and says what to show when one is empty. Problems come back per field.
 */
export function useAirportCodes() {
  const client = useQueryClient();
  return async (data: FormData, missing: Record<string, string>) => {
    const codes: Record<string, string> = {};
    const problems: Record<string, string> = {};
    await Promise.all(
      Object.entries(missing).map(async ([name, whenEmpty]) => {
        const text = formText(data, name).trim();
        const answer: Answer = text ? await codeOf(client, text) : { problem: whenEmpty };
        if ('code' in answer) codes[name] = answer.code;
        else problems[name] = answer.problem;
      }),
    );
    return { codes, problems };
  };
}
