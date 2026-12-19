import axios, { AxiosError } from 'axios';
import { ConfigService } from '@nestjs/config';
import { dateAt, dateValue, normalizeRequest } from './ai-tour.contract';
import type { Candidate, TourRequest } from './ai-tour.contract';
import { buildDraft, calculateBudget, validatePlan } from './ai-tour-plan';
import { AiTourResearchService } from './ai-tour-research.service';
import { AiTourAgents } from './ai-tour-agents';
import { parseGroundedResponse } from './ai-tour-grounding.service';
import { mergeDraft } from './ai-tour-conversation.contract';
import {
  AiTourService,
  capabilityMatches,
  jobCapability,
} from './ai-tour.service';
import { checkQuality } from './ai-tour-quality';
import {
  hasEventAlreadyArrived,
  measureWork,
  parseWorkflowEvent,
  workCounts,
} from './ai-tour-progress';

const input = {
  departure: 'TP.HCM',
  destinationIds: [1],
  suggestDestination: false,
  startDate: '2031-03-02',
  endDate: '2031-03-04',
  adults: 4,
  children: 2,
  childAges: [5, 8],
  group: 'FAMILY',
  transport: 'AIR',
  budgetAmount: 4_000_000,
  budgetBasis: 'PER_PERSON',
  currency: 'VND',
  flexibleBudget: false,
  includedCosts: ['flight', 'hotel', 'activity'],
  lodging: true,
  rooms: 2,
  guestsPerRoom: 3,
  preferences: ['Biển', 'Ẩm thực'],
  pace: 'RELAXED',
};
const limits = { maxDays: 10, maxGuests: 12, maxDestinations: 3 };
const normalized = normalizeRequest(input, limits, '2031-02-01');
const destinations = [{ id: 1, name: 'Đà Nẵng', image: null }];
const date = '2031-02-01T00:00:00Z';
const candidate = (
  ref: string,
  task: Candidate['task'],
  basis: NonNullable<Candidate['cost']>['basis'],
  unit: number,
): Candidate => ({
  ref,
  task,
  name: ref,
  detail: '',
  source: 'SerpApi',
  retrievedAt: date,
  cost: { unit, basis, currency: 'VND', status: 'ESTIMATED' },
});

describe('AI Tour contracts', () => {
  it('keeps a previously supplied duration when the departure date is added', () => {
    expect(
      mergeDraft({ durationDays: 3 }, { startDate: '2031-03-02' }),
    ).toEqual({
      durationDays: 3,
      startDate: '2031-03-02',
    });
  });

  it('requires the grounded answer, provider link and search suggestions together', () => {
    const response = {
      steps: [
        {
          type: 'google_search_result',
          result: [
            {
              search_suggestions:
                '<a href="https://www.google.com/search?q=a">A</a>',
            },
          ],
        },
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: 'A',
              annotations: [
                { type: 'url_citation', url: 'javascript:alert(1)' },
              ],
            },
          ],
        },
      ],
    };
    expect(parseGroundedResponse(response)).toBeNull();
    expect(
      parseGroundedResponse({ steps: response.steps.slice(1) }),
    ).toBeNull();
  });

  it('normalizes per-person budget for adults and children and derives trip duration', () => {
    expect(normalized).toMatchObject({
      totalBudget: 24_000_000,
      durationDays: 3,
      childAges: [5, 8],
    });
    expect(
      normalizeRequest(
        { ...input, budgetBasis: 'TOTAL_GROUP', budgetAmount: 24_000_000 },
        limits,
        '2031-02-01',
      ).totalBudget,
    ).toBe(24_000_000);
    expect(dateAt('2032-02-28', 2)).toBe('2032-03-01');
    expect(() => dateValue('2031-02-29')).toThrow();
  });

  it.each([
    ['past date', { startDate: '2031-01-01' }],
    ['end before start', { endDate: '2031-03-01' }],
    ['number of guests', { children: 10 }],
    ['invalid child ages', { childAges: [5] }],
    ['double destination mode', { suggestDestination: true }],
    ['hotel occupancy', { rooms: 1 }],
    ['currency', { currency: 'USD' }],
  ])('rejects invalid %s', (_label, change) => {
    expect(() =>
      normalizeRequest({ ...input, ...change }, limits, '2031-02-01'),
    ).toThrow();
  });

  it('skips lodging for a day trip', () => {
    expect(
      normalizeRequest(
        { ...input, endDate: input.startDate },
        limits,
        '2031-02-01',
      ),
    ).toMatchObject({ lodging: false, rooms: 0, durationDays: 1 });
  });

  it('accounts for quantities, inclusion, expired quotes and missing prices', () => {
    const results = calculateBudget(
      normalized,
      [
        candidate('flight-price', 'flight', 'PER_PERSON', 2_000_000),
        candidate('hotel-price', 'hotel', 'PER_ROOM', 7_000_000),
        {
          ...candidate('old', 'activity', 'PER_GROUP', 8_000_000),
          expiresAt: '2031-01-01T00:00:00Z',
        },
        candidate('food-price', 'food', 'PER_PERSON', 200_000),
      ],
      Date.parse(date),
    );
    expect(results.budget).toMatchObject({
      knownTotal: 26_000_000,
      remaining: -2_000_000,
      missing: ['activity'],
    });
    expect(
      results.items.map(({ total, included }) => ({ total, included })),
    ).toEqual([
      { total: 12_000_000, included: true },
      { total: 14_000_000, included: true },
      { total: 1_200_000, included: false },
    ]);
  });

  it('rejects overlaps, guessed places, and invented service references', () => {
    const draft = buildDraft(normalized, destinations, []);
    const day = draft.days[0];
    expect(() =>
      validatePlan(
        { ...draft, selectedRefs: ['flight:fiction'] },
        normalized,
        destinations,
        [],
      ),
    ).toThrow('Dịch vụ không thuộc kết quả');
    day.activities[0].ref = 'place:fiction';
    expect(() => validatePlan(draft, normalized, destinations, [])).toThrow(
      'Nguồn'.toLowerCase(),
    );
    day.activities[0].ref = null;
    day.activities[1].start = '10:00';
    expect(() => validatePlan(draft, normalized, destinations, [])).toThrow(
      'chồng giờ',
    );
    day.activities[1].start = '12:00';
    day.activities[0].title = 'Điểm đến chưa xác minh';
    expect(() => validatePlan(draft, normalized, destinations, [])).toThrow(
      'cần có nguồn',
    );
    expect(
      validatePlan(draft, normalized, destinations, [], { userEdit: true })
        .days[0].activities[0].title,
    ).toBe('Điểm đến chưa xác minh');
  });

  it('rejects verified activities placed before flight arrival', () => {
    const flight = {
      ...candidate('flight:roundtrip', 'flight', 'PER_GROUP', 1_000_000),
      end: '2031-03-02 11:30',
    };
    const place = candidate('activity:beach', 'activity', 'PER_GROUP', 200_000);
    const draft = buildDraft(normalized, destinations, [place]);
    expect(() =>
      validatePlan(
        { ...draft, selectedRefs: [flight.ref] },
        normalized,
        destinations,
        [place, flight],
      ),
    ).toThrow('trước giờ chuyến bay đến');
  });

  it('binds a callback token to its job, attempt and deadline', () => {
    const token = jobCapability('test-secret', 'job', 1, 1234);
    expect(
      capabilityMatches(token, jobCapability('test-secret', 'job', 1, 1234)),
    ).toBe(true);
    expect(
      capabilityMatches(token, jobCapability('test-secret', 'job', 2, 1234)),
    ).toBe(false);
    expect(
      capabilityMatches(token, jobCapability('test-secret', 'other', 1, 1234)),
    ).toBe(false);
    expect(capabilityMatches(token, 'invalid')).toBe(false);
  });
});

describe('AI Tour research and supervisor', () => {
  const context = (change: Partial<TourRequest> = {}) => ({
    request: { ...normalized, ...change },
    destinations,
    demo: false,
  });

  it('loads the provider return leg and only reports the matched round-trip price', async () => {
    const service = new AiTourResearchService(
      new ConfigService({ AI_TOUR_SERPAPI_KEY: 'fixture' }),
      {} as never,
    );
    const offer = (from: string, to: string, day: string, price: number) => ({
      price,
      flights: [
        {
          airline: 'Fixture',
          flight_number: from + to,
          departure_airport: { id: from, time: day + ' 08:00' },
          arrival_airport: { id: to, time: day + ' 09:00' },
        },
      ],
    });
    const provider = jest
      .spyOn(axios, 'get')
      .mockResolvedValueOnce({
        data: {
          search_parameters: { currency: 'VND' },
          best_flights: [
            {
              ...offer('SGN', 'DAD', normalized.startDate, 500000),
              departure_token: 'test-token',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          search_parameters: { currency: 'VND' },
          best_flights: [offer('DAD', 'SGN', normalized.endDate, 1200000)],
        },
      });
    try {
      const response = await service.run(
        'flight',
        context({
          adults: 1,
          children: 0,
          childAges: [],
          flightType: 'ROUND_TRIP',
        }),
      );
      expect(provider.mock.calls[1][1]?.params).toMatchObject({
        type: 1,
        departure_token: 'test-token',
      });
      expect(response.candidates[0]).toMatchObject({
        flight: { returnSegments: [{ from: 'DAD', to: 'SGN' }] },
        cost: { unit: 1200000, status: 'ESTIMATED' },
      });
    } finally {
      provider.mockRestore();
    }
  });

  it('skips irrelevant specialists and reports missing credentials honestly', async () => {
    const service = new AiTourResearchService(new ConfigService(), {} as never);
    await expect(
      service.run('flight', context({ transport: 'CAR' })),
    ).resolves.toEqual({ status: 'SKIPPED', candidates: [] });
    await expect(
      service.run('hotel', context({ lodging: false })),
    ).resolves.toEqual({ status: 'SKIPPED', candidates: [] });
    await expect(service.run('hotel', context({ rooms: 1 }))).resolves.toEqual({
      status: 'UNAVAILABLE',
      candidates: [],
      code: 'MISSING_CONFIGURATION',
    });
  });

  it('uses only provider rates that match currency and does not treat one flight price as the group total', async () => {
    const service = new AiTourResearchService(
      new ConfigService({ AI_TOUR_SERPAPI_KEY: 'test' }),
      {} as never,
    );
    const provider = jest
      .spyOn(axios, 'get')
      .mockResolvedValueOnce({
        data: {
          search_parameters: { currency: 'VND' },
          search_metadata: {
            google_flights_url: 'https://www.google.com/travel/flights?hl=vi',
          },
          best_flights: [
            {
              price: 2_000_000,
              flights: [
                {
                  airline: 'Test',
                  flight_number: 'TT01',
                  departure_airport: { time: '2031-03-02 08:00' },
                  arrival_airport: { time: '2031-03-02 09:00' },
                },
              ],
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          search_parameters: { currency: 'VND' },
          properties: [
            {
              name: 'Test Lodging',
              property_token: 'provider-key',
              link: 'https://hotel.example.test/',
              total_rate: { extracted_after_taxes_fees: 1_000_000 },
            },
            {
              name: 'Another hotel',
              property_token: 'hotel-2',
              link: 'javascript:alert(1)',
              rate_per_night: { extracted_lowest: 500_000 },
              total_rate: { extracted_lowest: 1_400_000 },
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          search_parameters: { currency: 'USD' },
          properties: [
            {
              name: 'Hotel priced in dollars',
              property_token: 'hotel-3',
              total_rate: { extracted_lowest: 75 },
            },
          ],
        },
      });
    try {
      const result = await service.run('flight', context());
      expect(result.status).toBe('COMPLETED');
      expect(result.candidates[0].cost).toBeUndefined();
      expect(result.candidates[0].url).toBe(
        'https://www.google.com/travel/flights?hl=vi',
      );
      expect(provider.mock.calls[0][1]?.params).toMatchObject({
        departure_id: 'SGN',
        arrival_id: 'DAD',
        adults: 4,
        children: 2,
      });
      const lodging = await service.run(
        'hotel',
        context({ rooms: 1, childAges: [0, 8] }),
      );
      expect(provider.mock.calls[1][1]?.params).toMatchObject({
        children_ages: '1,8',
      });
      expect(lodging.candidates[0]).toMatchObject({
        url: 'https://hotel.example.test/',
        cost: {
          basis: 'PER_GROUP',
          unit: 1_000_000,
          status: 'ESTIMATED',
          fees: 'INCLUDED',
        },
      });
      expect(lodging.candidates[1].url).toBeUndefined();
      expect(lodging.candidates[1].cost).toMatchObject({
        unit: 1_400_000,
        fees: 'UNKNOWN',
      });
      const foreignCurrency = await service.run('hotel', context({ rooms: 1 }));
      expect(foreignCurrency.candidates[0].cost).toBeUndefined();
    } finally {
      provider.mockRestore();
    }
  });

  it('preserves mandatory task needs and the selected locations even if the supervisor suggests another location', async () => {
    const agents = new AiTourAgents({
      streamAnswer: async function* () {
        yield await Promise.resolve(
          '{"destinationId":999,"researchFood":false}',
        );
      },
    } as never);
    const result = await agents.supervise(
      { ...normalized, dietary: 'Ăn chay' },
      destinations,
    );
    expect(result).toEqual({ destinations, researchFood: true });
  });
});

describe('AI Tour workflow progress and quality gate', () => {
  const budgeted = normalizeRequest(
    { ...input, budgetAmount: 10_000_000, budgetBasis: 'TOTAL_GROUP' },
    limits,
    '2031-02-01',
  );

  it('rejects stale or forged event sequence and ignores replays of earlier valid events', () => {
    const id = 'fixture-job';
    const event = {
      schemaVersion: 1,
      eventId: 'test-exec:1:flight',
      jobId: id,
      taskId: id + ':flight',
      executionId: 'test-exec',
      stage: 'flight',
      taskType: 'flight',
      status: 'RUNNING',
      messageCode: 'STEP_STARTED',
      occurredAt: new Date().toISOString(),
      attempt: 1,
      sequenceNumber: 4,
    };
    const parsed = parseWorkflowEvent(event, id, 1, 'test-exec', 'flight');
    expect(parsed).toEqual(event);
    expect(hasEventAlreadyArrived({ event: parsed, reports: {} }, parsed)).toBe(
      true,
    );
    expect(() =>
      parseWorkflowEvent(
        { ...event, sequenceNumber: 1 },
        id,
        1,
        'test-exec',
        'flight',
      ),
    ).toThrow();
    expect(() =>
      parseWorkflowEvent(event, id, 2, 'test-exec', 'flight'),
    ).toThrow();
  });

  it('returns a repairable budget result without marking missing prices as free', () => {
    const offers = [
      candidate('flight:expensive', 'flight', 'PER_GROUP', 18_000_000),
      candidate('flight:cheaper', 'flight', 'PER_GROUP', 11_000_000),
    ];
    const draft = {
      ...buildDraft(budgeted, destinations, []),
      selectedRefs: [offers[0].ref],
    };
    const { report, plan } = checkQuality(
      draft,
      budgeted,
      destinations,
      offers,
    );
    expect(report).toMatchObject({
      passed: false,
      repairable: true,
      missingData: ['hotel', 'activity'],
    });
    expect(plan?.budget.remaining).toBe(-8_000_000);
    expect(
      checkQuality(
        { ...draft, selectedRefs: ['unverified'] },
        budgeted,
        destinations,
        offers,
      ).report,
    ).toMatchObject({ passed: false, repairable: false });
  });

  it('reports missing mandatory stops separately from costs', () => {
    const request = { ...budgeted, requiredPlaces: ['Bà Nà'] };
    const result = checkQuality(
      buildDraft(request, destinations, []),
      request,
      destinations,
      [],
    );
    expect(result.report).toMatchObject({
      passed: false,
      repairable: false,
      errors: ['Chưa xếp được điểm bắt buộc: Bà Nà.'],
    });
  });

  it('retries a provider timeout once and reports the actual attempt count', async () => {
    const research = new AiTourResearchService(
      new ConfigService({ AI_TOUR_SERPAPI_KEY: 'fixture' }),
      {} as never,
    );
    const provider = jest
      .spyOn(axios, 'get')
      .mockRejectedValue(new AxiosError('fixture timeout', 'ECONNABORTED'));
    try {
      const counts = workCounts();
      const result = await measureWork(counts, () =>
        research.run('flight', {
          request: budgeted,
          destinations,
          demo: false,
        }),
      );
      expect(result).toMatchObject({
        status: 'FAILED',
        code: 'PROVIDER_TIMEOUT',
        candidates: [],
      });
      expect(counts).toMatchObject({ providerRequests: 2, providerRetries: 1 });
    } finally {
      provider.mockRestore();
    }
  });

  it('translates advisory codes without allowing AI to set the gate result or introduce prices', async () => {
    const agents = new AiTourAgents({
      streamAnswer: async function* () {
        yield await Promise.resolve(
          '{"concerns":["PACE","LIVE_QUOTE"],"passed":true}',
        );
      },
    } as never);
    const advice = await agents.review(
      budgeted,
      buildDraft(budgeted, destinations, []),
    );
    expect(advice).toHaveLength(1);
    expect(advice[0]).toContain('nhịp độ');
  });

  it('limits optimization to two rounds and preserves the itinerary, dates, and party', async () => {
    const prices = [18_000_000, 16_000_000, 14_000_000, 9_000_000];
    const offers = prices.map((value, index) =>
      candidate('flight:' + index, 'flight', 'PER_GROUP', value),
    );
    const draft = {
      ...buildDraft(budgeted, destinations, []),
      selectedRefs: [offers[0].ref],
    };
    const optimize = jest
      .fn()
      .mockResolvedValueOnce({ selectedRefs: [offers[1].ref] })
      .mockResolvedValueOnce({ selectedRefs: [offers[2].ref] })
      .mockResolvedValueOnce({ selectedRefs: [offers[3].ref] });
    const service = new AiTourService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { optimize } as never,
      new ConfigService({ AI_TOUR_MAX_OPTIMIZATION_ROUNDS: '50' }),
    );
    const counts = workCounts();
    const result = await measureWork(counts, () =>
      service['optimize']({
        draft,
        request: budgeted,
        destinations,
        candidates: offers,
        demo: false,
      } as never),
    );
    expect(optimize).toHaveBeenCalledTimes(2);
    expect(counts.optimizationRounds).toBe(2);
    expect(result.changes?.draft).toMatchObject({
      days: draft.days,
      selectedRefs: [offers[2].ref],
    });
    expect(result.quality?.passed).toBe(false);
  });
});
