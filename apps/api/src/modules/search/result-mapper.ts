import { money, type Money } from '../../shared/money';
import {
  FlightStatus,
  type FlightInfo,
  type PassengerType,
  type PriceLine,
  type PriceQuote,
} from '../flight-catalog/index';
import type { SearchResult, SearchSegment } from './search-api';

/** One priced leg of an itinerary, in flight order. */
interface PricedLeg {
  flight: FlightInfo;
  quote: PriceQuote;
}

/**
 * Maps a Catalog flight and its party quote to one comparison row (US-FS-02 AC-1). Copies, never
 * computes: the total and the breakdown are the Catalog's quote as given.
 */
export function toSearchResult(
  flight: FlightInfo,
  quote: PriceQuote,
  availableSeats: number,
): SearchResult {
  const result = toItineraryResult([{ flight, quote }], availableSeats);
  if (!result)
    throw new Error(`Flight ${flight.id} was priced in a currency that cannot be summed`);
  return result;
}

/**
 * US-FS-08: maps two priced flights into one connecting itinerary. The total, the adult fare and
 * each breakdown line are the sums of the legs' quotes; the duration includes the layover. A pair
 * priced in two currencies cannot be compared as one total, so it is dropped (null).
 */
export function toConnectionResult(
  first: FlightInfo,
  firstQuote: PriceQuote,
  second: FlightInfo,
  secondQuote: PriceQuote,
  availableSeats: number,
): SearchResult | null {
  return toItineraryResult(
    [
      { flight: first, quote: firstQuote },
      { flight: second, quote: secondQuote },
    ],
    availableSeats,
  );
}

function toItineraryResult(legs: PricedLeg[], availableSeats: number): SearchResult | null {
  const first = legs[0].flight;
  const last = legs[legs.length - 1].flight;
  const cabin = legs[0].quote.cabin;
  const adultFare = sumMoney(legs.map(({ flight, quote }) => adultFareOf(flight, quote)));
  // A direct flight's quote is used as given, so Search never recomputes the Catalog's price.
  const total =
    legs.length === 1 ? legs[0].quote.total : sumMoney(legs.map(({ quote }) => quote.total));
  if (!adultFare || !total) return null;
  const breakdown =
    legs.length === 1 ? legs[0].quote.lines : combineLines(legs.map(({ quote }) => quote.lines));
  if (!breakdown) return null;

  return {
    flightId: legs.length === 1 ? first.id : legs.map(({ flight }) => flight.id).join('~'),
    flightNumber: legs.map(({ flight }) => flight.flightNumber).join(' + '),
    airline: { code: first.airline.code, name: first.airline.name },
    origin: first.origin,
    destination: last.destination,
    departureLocal: first.scheduledDepartureLocal,
    arrivalLocal: last.scheduledArrivalLocal,
    departureUtc: first.scheduledDepartureUtc,
    arrivalUtc: last.scheduledArrivalUtc,
    ...estimateOf(first),
    status: overallStatus(legs.map(({ flight }) => flight.status)),
    durationMinutes: elapsedMinutes(first.scheduledDepartureUtc, last.scheduledArrivalUtc),
    stops: legs.length - 1,
    cabin,
    availableSeats,
    adultFare,
    total,
    breakdown,
    legs: legs.map(({ flight }) => segmentOf(flight)),
  };
}

/** One adult's fare in the requested cabin, from the Catalog's flight. */
function adultFareOf(flight: FlightInfo, quote: PriceQuote): Money {
  const fare = flight.fares[quote.cabin];
  if (!fare) throw new Error(`Flight ${flight.id} was priced in a cabin with no fare`);
  return fare;
}

/** The estimated departure of a DELAYED flight, shown beside the scheduled one. */
function estimateOf(
  flight: FlightInfo,
): Pick<SearchResult, 'estimatedDepartureLocal' | 'estimatedDepartureUtc'> {
  if (!flight.estimatedDepartureUtc || !flight.estimatedDepartureLocal) return {};
  return {
    estimatedDepartureLocal: flight.estimatedDepartureLocal,
    estimatedDepartureUtc: flight.estimatedDepartureUtc,
  };
}

function segmentOf(flight: FlightInfo): SearchSegment {
  return {
    flightId: flight.id,
    flightNumber: flight.flightNumber,
    airline: { code: flight.airline.code, name: flight.airline.name },
    origin: flight.origin,
    destination: flight.destination,
    departureLocal: flight.scheduledDepartureLocal,
    arrivalLocal: flight.scheduledArrivalLocal,
    departureUtc: flight.scheduledDepartureUtc,
    arrivalUtc: flight.scheduledArrivalUtc,
    ...estimateOf(flight),
    status: flight.status,
    durationMinutes: flight.durationMinutes,
  };
}

/** A delay anywhere in the itinerary is shown as the itinerary's status. */
function overallStatus(statuses: FlightStatus[]): FlightStatus {
  return statuses.includes(FlightStatus.Delayed) ? FlightStatus.Delayed : statuses[0];
}

/** Door-to-door minutes: first departure to last arrival, including the layover. */
function elapsedMinutes(departure: Date, arrival: Date): number {
  return Math.round((arrival.getTime() - departure.getTime()) / 60_000);
}

/** Adds amounts only when they share a currency; null means the legs cannot be compared. */
function sumMoney(amounts: Money[]): Money | null {
  const currency = amounts[0].currency;
  if (amounts.some((amount) => amount.currency !== currency)) return null;
  return money(
    amounts.reduce((sum, amount) => sum + amount.amountMinor, 0),
    currency,
  );
}

/**
 * One line per passenger type across every leg, so the lines still add up to the itinerary total.
 * The party is the same on each leg, so the count is taken once and the unit prices are summed.
 */
function combineLines(perLeg: PriceLine[][]): PriceLine[] | null {
  const byType = new Map<PassengerType, PriceLine>();
  for (const line of perLeg.flat()) {
    const existing = byType.get(line.passengerType);
    if (!existing) {
      byType.set(line.passengerType, {
        passengerType: line.passengerType,
        count: line.count,
        unitPrice: line.unitPrice,
        amount: line.amount,
      });
      continue;
    }
    const unitPrice = sumMoney([existing.unitPrice, line.unitPrice]);
    const amount = sumMoney([existing.amount, line.amount]);
    if (!unitPrice || !amount) return null;
    byType.set(line.passengerType, {
      passengerType: line.passengerType,
      count: existing.count,
      unitPrice,
      amount,
    });
  }
  return [...byType.values()];
}
