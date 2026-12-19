import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import axios from 'axios';
import { Destination } from '../../models/TourModel/destination.model';
import { Itinerary } from '../../models/TourModel/itinerary.model';
import { Tour } from '../../models/TourModel/tour.model';
import { redactContact } from './ai-tour-agents';
import { trackWork } from './ai-tour-progress';
import type { FailureCode } from './ai-tour-progress';
import type {
  Candidate,
  DestinationRef,
  TourRequest,
} from './ai-tour.contract';

export type ResearchTask = Candidate['task'];
export interface ResearchResult {
  status: 'COMPLETED' | 'UNAVAILABLE' | 'FAILED' | 'SKIPPED';
  candidates: Candidate[];
  code?: FailureCode;
}

type ProviderItem = Record<string, unknown>;
type ResearchContext = {
  request: TourRequest;
  destinations: DestinationRef[];
  demo: boolean;
};
type Specialist = (
  context: ResearchContext,
) => Candidate[] | Promise<Candidate[]>;

const airportByCity: Record<string, string> = {
  'ha noi': 'HAN',
  'ho chi minh': 'SGN',
  'tp.hcm': 'SGN',
  'sai gon': 'SGN',
  'da nang': 'DAD',
  'da lat': 'DLI',
  'phu quoc': 'PQC',
  'nha trang': 'CXR',
  'hai phong': 'HPH',
  hue: 'HUI',
  'quy nhon': 'UIH',
  'can tho': 'VCA',
  'quang ninh': 'VDO',
  vinh: 'VII',
};

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[Đđ]/g, 'd')
    .toLowerCase()
    .trim();
const rawObject = (value: unknown): ProviderItem =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as ProviderItem)
    : {};
const rawArray = (value: unknown) =>
  Array.isArray(value) ? value.map(rawObject) : [];
const label = (value: unknown, size = 120) =>
  typeof value === 'string' ? value.trim().slice(0, size) : '';
const price = (value: unknown) =>
  typeof value === 'number' && value > 0 && value <= 1_000_000_000
    ? Math.round(value)
    : undefined;
function publicLink(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.searchParams.has('api_key')
    )
      return url;
  } catch {
    return undefined;
  }
}
const stableRef = (task: ResearchTask, key: string) =>
  task + ':' + createHash('sha256').update(key).digest('hex').slice(0, 24);
const isFiniteNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value);

function providerFailure(error: unknown): FailureCode {
  if (!axios.isAxiosError(error)) return 'PROVIDER_FAILURE';
  const status = error.response?.status;
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
    return 'PROVIDER_TIMEOUT';
  if (status === 429) return 'RATE_LIMIT';
  if (status === 401 || status === 403) return 'PROVIDER_AUTH';
  return 'PROVIDER_FAILURE';
}

@Injectable()
export class AiTourResearchService {
  private readonly providerKey: string;
  private readonly routeKey: string;
  private readonly timeout: number;
  private readonly maxResults: number;

  constructor(
    config: ConfigService,
    @InjectModel(Tour) private readonly tours: typeof Tour,
  ) {
    this.providerKey = config.get<string>('AI_TOUR_SERPAPI_KEY')?.trim() || '';
    this.routeKey =
      config.get<string>('AI_TOUR_GOOGLE_ROUTES_KEY')?.trim() || '';
    this.timeout = Math.min(
      20_000,
      Math.max(
        2_000,
        Number(config.get('AI_TOUR_PROVIDER_TIMEOUT_MS')) || 7_000,
      ),
    );
    this.maxResults = Math.min(
      8,
      Math.max(1, Number(config.get('AI_TOUR_PROVIDER_MAX_RESULTS')) || 4),
    );
  }

  get availableSources() {
    return {
      serpApi: Boolean(this.providerKey),
      googleRoutes: Boolean(this.routeKey),
    };
  }

  async run(
    task: ResearchTask,
    context: ResearchContext,
  ): Promise<ResearchResult> {
    const { request, demo } = context;
    if (
      (task === 'flight' && !['AIR', 'AUTO'].includes(request.transport)) ||
      (task === 'hotel' && !request.lodging)
    ) {
      return { status: 'SKIPPED', candidates: [] };
    }
    const needsSerpApi =
      task === 'flight' || task === 'hotel' || task === 'food';
    const lacksProvider =
      (needsSerpApi && !this.providerKey) ||
      (task === 'transport' && request.transport === 'CAR' && !this.routeKey);
    if (!demo && lacksProvider)
      return {
        status: 'UNAVAILABLE',
        candidates: [],
        code: 'MISSING_CONFIGURATION',
      };
    const handlers: Record<ResearchTask, Specialist> = {
      flight: (input) => this.flights(input),
      hotel: (input) => this.hotels(input),
      destination: (input) => this.destinations(input),
      food: (input) => this.places(input, 'food'),
      transport: (input) => this.transport(input),
      activity: (input) => this.activities(input),
    };
    try {
      const candidates =
        demo && task !== 'destination' && task !== 'activity'
          ? this.demo(task, context)
          : await handlers[task](context);
      const unique = [
        ...new Map(
          candidates.map((candidate) => [candidate.ref, candidate]),
        ).values(),
      ];
      return {
        status: candidates.length ? 'COMPLETED' : 'UNAVAILABLE',
        candidates: unique.slice(0, this.maxResults * 2).map((candidate) => ({
          ...candidate,
          dataStatus:
            candidate.cost?.status ||
            (candidate.source === 'Demo' ? 'DEMO' : 'UNAVAILABLE'),
        })),
        ...(candidates.length ? {} : { code: 'NO_RESULTS' as const }),
      };
    } catch (error) {
      return { status: 'FAILED', candidates: [], code: providerFailure(error) };
    }
  }

  private async serp(
    params: Record<string, string | number>,
  ): Promise<ProviderItem> {
    for (let attempt = 0; ; attempt++) {
      try {
        trackWork('providerRequests');
        if (attempt > 0) trackWork('providerRetries');
        const response = await axios.get('https://serpapi.com/search.json', {
          params: { hl: 'vi', gl: 'vn', api_key: this.providerKey, ...params },
          timeout: this.timeout,
          maxRedirects: 0,
          maxContentLength: 2_000_000,
        });
        const data = rawObject(response.data);
        if (data.error) throw new Error('Travel data unavailable');
        return data;
      } catch (error) {
        const status = axios.isAxiosError(error)
          ? error.response?.status
          : undefined;
        if (
          attempt >= 1 ||
          !axios.isAxiosError(error) ||
          (status && status !== 429 && status < 500)
        )
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
  }

  private async flights({
    request,
    destinations,
  }: ResearchContext): Promise<Candidate[]> {
    if (
      !this.providerKey ||
      destinations.length !== 1 ||
      (request.children && request.childAges.length !== request.children)
    )
      return [];
    const departure =
      request.departureAirport || airportByCity[normalize(request.departure)];
    const arrival =
      request.arrivalAirport || airportByCity[normalize(destinations[0].name)];
    if (!departure || !arrival || departure === arrival) return [];
    const flightType = request.flightType ?? 'ROUND_TRIP';
    const query = {
      engine: 'google_flights',
      departure_id: departure,
      arrival_id: arrival,
      outbound_date: request.startDate,
      ...(flightType === 'ROUND_TRIP' ? { return_date: request.endDate } : {}),
      type: flightType === 'ONE_WAY' ? 2 : 1,
      adults: request.adults,
      children: request.childAges.filter((age) => age >= 2).length,
      infants_on_lap: request.childAges.filter((age) => age < 2).length,
      currency: request.currency,
    };
    const data = await this.serp(query);
    const searchLink = publicLink(
      rawObject(data.search_metadata).google_flights_url,
    );
    const flightsUrl =
      searchLink?.origin === 'https://www.google.com' &&
      searchLink.pathname === '/travel/flights'
        ? searchLink.href
        : undefined;
    const flights = (response: Record<string, unknown>) => [
      ...rawArray(response.best_flights),
      ...rawArray(response.other_flights),
    ];
    const segments = (legs: ReturnType<typeof rawArray>) =>
      legs.map((leg) => ({
        number: label(leg.flight_number),
        from: label(rawObject(leg.departure_airport).id),
        to: label(rawObject(leg.arrival_airport).id),
        departure: label(rawObject(leg.departure_airport).time),
        arrival: label(rawObject(leg.arrival_airport).time),
      }));
    const results = await Promise.all(
      flights(data)
        .slice(0, this.maxResults)
        .map(async (item, index): Promise<Candidate[]> => {
          const legs = rawArray(item.flights);
          const first = legs[0];
          const last = legs.at(-1);
          const outboundTime = label(rawObject(first?.departure_airport).time);
          const inboundTime = label(rawObject(last?.arrival_airport).time);
          const identifier =
            legs.map((leg) => label(leg.flight_number)).join('/') +
            outboundTime;
          if (!first || !last || !label(first.airline) || !identifier)
            return [];
          let returning: ReturnType<typeof segments> | undefined;
          let pricedOffer = flightType === 'ONE_WAY' ? item : undefined;
          let reportedCurrency = rawObject(data.search_parameters).currency;
          const departureToken = item.departure_token;
          if (
            flightType === 'ROUND_TRIP' &&
            index < 2 &&
            typeof departureToken === 'string' &&
            /^[\w+/=-]{1,4096}$/.test(departureToken)
          ) {
            try {
              const response = await this.serp({
                ...query,
                departure_token: departureToken,
              });
              for (const offer of flights(response).slice(0, 6)) {
                const legsBack = segments(rawArray(offer.flights));
                if (
                  legsBack[0]?.from !== arrival ||
                  legsBack.at(-1)?.to !== departure ||
                  !legsBack[0].departure.startsWith(request.endDate)
                )
                  continue;
                returning = legsBack;
                pricedOffer = offer;
                reportedCurrency = rawObject(
                  response.search_parameters,
                ).currency;
                break;
              }
            } catch {
              // The outbound evidence is still usable when the return search fails.
            }
          }
          const amount =
            request.adults + request.children === 1 &&
            reportedCurrency === request.currency
              ? price(pricedOffer?.price)
              : undefined;
          const retrievedAt = new Date().toISOString();
          return [
            {
              ref: stableRef('flight', identifier),
              task: 'flight',
              source: 'SerpApi',
              providerId: identifier,
              url: flightsUrl,
              name: label(first.airline) + ' · ' + departure + ' → ' + arrival,
              start: outboundTime,
              end: inboundTime,
              flight: {
                type: flightType,
                segments: segments(legs),
                ...(returning ? { returnSegments: returning } : {}),
              },
              retrievedAt,
              detail:
                legs
                  .map((leg) => label(leg.flight_number))
                  .filter(Boolean)
                  .join(', ') +
                ' · ' +
                Math.max(0, legs.length - 1) +
                ' điểm dừng chặng đi. ' +
                (flightType === 'ROUND_TRIP' && !returning
                  ? 'Lịch về cần xác nhận. '
                  : '') +
                'Hành lý và phạm vi giá cần kiểm tra với nhà cung cấp.',
              ...(amount
                ? {
                    cost: {
                      basis: 'PER_GROUP',
                      unit: amount,
                      currency: request.currency,
                      status: 'ESTIMATED',
                      fees: 'UNKNOWN',
                    } as const,
                    refreshAfter: new Date(
                      Date.now() + 15 * 60_000,
                    ).toISOString(),
                  }
                : {}),
            },
          ];
        }),
    );
    return results.flat();
  }

  private async hotels({
    request,
    destinations,
  }: ResearchContext): Promise<Candidate[]> {
    if (
      !this.providerKey ||
      destinations.length !== 1 ||
      !request.lodging ||
      request.rooms !== 1 ||
      (request.children && request.childAges.length !== request.children)
    )
      return [];
    const data = await this.serp({
      engine: 'google_hotels',
      q: [
        request.lodgingType || 'Khách sạn',
        destinations[0].name,
        request.hotelArea,
        request.hotelClass,
        ...request.amenities,
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 280),
      check_in_date: request.startDate,
      check_out_date: request.endDate,
      adults: request.adults,
      children: request.children,
      ...(request.children
        ? {
            children_ages: request.childAges
              .map((age) => Math.max(1, age))
              .join(','),
          }
        : {}),
      currency: request.currency,
    });
    const params = rawObject(data.search_parameters);
    return rawArray(data.properties)
      .slice(0, this.maxResults)
      .flatMap((item) => {
        const providerId = label(item.property_token, 300);
        const name = label(item.name);
        if (!name || !providerId) return [];
        const total = rawObject(item.total_rate);
        const amountWithFees = price(total.extracted_after_taxes_fees);
        const amount =
          params.currency === request.currency
            ? (amountWithFees ??
              price(total.extracted_lowest) ??
              price(total.extracted_display_price))
            : undefined;
        return [
          {
            ref: stableRef('hotel', providerId),
            task: 'hotel',
            source: 'SerpApi',
            providerId,
            name,
            url: publicLink(item.link)?.href,
            stay: {
              nights: request.durationDays - 1,
              rooms: request.rooms,
              checkIn: request.startDate,
              checkOut: request.endDate,
              nightly:
                params.currency === request.currency
                  ? price(
                      rawObject(item.rate_per_night).extracted_after_taxes_fees,
                    )
                  : undefined,
            },
            retrievedAt: new Date().toISOString(),
            destinationId: destinations[0].id,
            address: label(item.address),
            detail: [
              label(item.hotel_class),
              label(item.check_in_time)
                ? 'Giờ nhận phòng tham khảo: ' + label(item.check_in_time)
                : '',
              'Cần xác nhận sức chứa và tình trạng phòng.',
            ]
              .filter(Boolean)
              .join(' · '),
            ...(amount
              ? {
                  cost: {
                    basis: 'PER_GROUP',
                    unit: amount,
                    currency: request.currency,
                    status: 'ESTIMATED',
                    fees: amountWithFees ? 'INCLUDED' : 'UNKNOWN',
                  } as const,
                  refreshAfter: new Date(
                    Date.now() + 30 * 60_000,
                  ).toISOString(),
                }
              : {}),
          },
        ];
      });
  }

  private destinations({ destinations }: ResearchContext): Candidate[] {
    return destinations.map((destination) => ({
      ref: 'destination:' + destination.id,
      task: 'destination',
      name: destination.name,
      detail: 'Khám phá khu vực theo lịch trình của bạn.',
      source: 'TripHeaven',
      destinationId: destination.id,
      retrievedAt: new Date().toISOString(),
    }));
  }

  private async activities(context: ResearchContext): Promise<Candidate[]> {
    if (context.demo) return this.catalogActivities(context);
    const [catalog, places] = await Promise.allSettled([
      this.catalogActivities(context),
      this.places(context, 'activity'),
    ]);
    const candidates = [catalog, places].flatMap((result) =>
      result.status === 'fulfilled' ? result.value : [],
    );
    if (
      !candidates.length &&
      (catalog.status === 'rejected' || places.status === 'rejected')
    )
      throw new Error('Activity data unavailable');
    return candidates;
  }

  private async catalogActivities({
    destinations,
  }: ResearchContext): Promise<Candidate[]> {
    if (!destinations.length) return [];
    const results = await this.tours.findAll({
      where: { status: 'active' },
      attributes: ['tour_id', 'name'],
      include: [
        {
          model: Destination,
          where: {
            destination_id: { [Op.in]: destinations.map((item) => item.id) },
          },
          through: { attributes: [] },
        },
        {
          model: Itinerary,
          attributes: ['itinerary_id', 'day_number', 'title'],
        },
      ],
      limit: 6,
    });
    return results
      .flatMap((tour) =>
        (tour.itineraries || []).flatMap((item) => {
          const name = label(item.getDataValue('title'));
          return name
            ? [
                {
                  ref: 'activity:catalog:' + item.getDataValue('itinerary_id'),
                  task: 'activity' as const,
                  name,
                  detail:
                    'Gợi ý từ lịch trình ' +
                    label(tour.name) +
                    ' trong danh mục TripHeaven.',
                  source: 'TripHeaven' as const,
                  url: '/trip/' + tour.tour_id,
                  retrievedAt: new Date().toISOString(),
                },
              ]
            : [];
        }),
      )
      .slice(0, this.maxResults);
  }

  private async places(
    context: ResearchContext,
    task: 'food' | 'activity',
  ): Promise<Candidate[]> {
    if (!this.providerKey || !context.destinations.length) return [];
    const outcomes = await Promise.allSettled(
      context.destinations
        .slice(0, 2)
        .map((destination) =>
          this.placesAt(context.request, destination, task),
        ),
    );
    const accepted = outcomes.flatMap((outcome) =>
      outcome.status === 'fulfilled' ? outcome.value : [],
    );
    if (!accepted.length) {
      const failed = outcomes.find((outcome) => outcome.status === 'rejected');
      if (failed) throw failed.reason;
    }
    return accepted;
  }

  private async placesAt(
    request: TourRequest,
    destination: DestinationRef,
    task: 'food' | 'activity',
  ): Promise<Candidate[]> {
    const q =
      (task === 'food'
        ? 'nhà hàng ' + redactContact(request.dietary)
        : 'điểm tham quan ' + redactContact(request.requiredPlaces.join(' '))
      ).slice(0, 180) +
      ' ' +
      destination.name;
    const data = await this.serp({ engine: 'google_maps', type: 'search', q });
    return rawArray(data.local_results)
      .slice(0, 12)
      .flatMap((item): Candidate[] => {
        const providerId = label(item.place_id || item.data_id);
        const name = label(item.title);
        const address = label(item.address, 250);
        const area = normalize(destination.name).replace(
          /^(?:thanh pho|tinh|dao|vinh)\s+/,
          '',
        );
        if (!providerId || !name || !area || !normalize(address).includes(area))
          return [];
        const gps = rawObject(item.gps_coordinates);
        const operating = rawObject(item.operating_hours);
        const openingHours = Object.fromEntries(
          [
            'monday',
            'tuesday',
            'wednesday',
            'thursday',
            'friday',
            'saturday',
            'sunday',
          ]
            .map((day) => [day, label(operating[day], 100)])
            .filter(([, hours]) => hours),
        );
        const coordinates =
          isFiniteNumber(gps.latitude) &&
          isFiniteNumber(gps.longitude) &&
          Math.abs(gps.latitude as number) <= 90 &&
          Math.abs(gps.longitude as number) <= 180
            ? { lat: gps.latitude as number, lng: gps.longitude as number }
            : undefined;
        return [
          {
            ref: stableRef(task, providerId),
            task,
            source: 'SerpApi',
            providerId,
            name,
            detail: label(item.type),
            address,
            area: destination.name,
            url: publicLink(item.website)?.href,
            ...(Object.keys(openingHours).length ? { openingHours } : {}),
            coordinates,
            destinationId: destination.id,
            retrievedAt: new Date().toISOString(),
          },
        ];
      })
      .slice(0, this.maxResults);
  }

  private async transport({
    request,
    destinations,
  }: ResearchContext): Promise<Candidate[]> {
    if (
      !this.routeKey ||
      request.transport !== 'CAR' ||
      destinations.length !== 1
    )
      return [];
    trackWork('providerRequests');
    const { data } = await axios.post<unknown>(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        origin: { address: redactContact(request.departure) },
        destination: { address: destinations[0].name },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_UNAWARE',
        languageCode: 'vi-VN',
      },
      {
        timeout: this.timeout,
        maxRedirects: 0,
        maxContentLength: 250_000,
        headers: {
          'X-Goog-Api-Key': this.routeKey,
          'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
        },
      },
    );
    const route = rawArray(rawObject(data).routes)[0];
    if (
      !route ||
      !isFiniteNumber(route.distanceMeters) ||
      !/^\d+s$/.test(label(route.duration))
    )
      return [];
    const minutes = Math.ceil(Number(label(route.duration).slice(0, -1)) / 60);
    const distance = Math.round((route.distanceMeters as number) / 1000);
    const directions = new URLSearchParams({
      api: '1',
      origin: redactContact(request.departure),
      destination: destinations[0].name,
      travelmode: 'driving',
    });
    return [
      {
        ref: stableRef(
          'transport',
          request.departure + ':' + destinations[0].id,
        ),
        task: 'transport',
        source: 'Google Routes',
        name: 'Di chuyển bằng xe cá nhân',
        url: 'https://www.google.com/maps/dir/?' + directions.toString(),
        detail:
          distance + ' km · khoảng ' + minutes + ' phút theo Google Routes.',
        retrievedAt: new Date().toISOString(),
      },
    ];
  }

  private demo(
    task: 'flight' | 'hotel' | 'food' | 'transport',
    { request }: ResearchContext,
  ): Candidate[] {
    const labels = {
      flight: 'Phương án chuyến bay mẫu',
      hotel: 'Phương án lưu trú mẫu',
      food: 'Bữa ăn mẫu',
      transport: 'Di chuyển mẫu',
    };
    const unit = {
      flight: 1_100_000,
      hotel: 900_000,
      food: 150_000,
      transport: 500_000,
    };
    return [
      {
        ref: task + ':demo',
        task,
        source: 'Demo',
        name: labels[task],
        detail: 'Dữ liệu minh họa, không thể đặt.',
        retrievedAt: new Date().toISOString(),
        cost: {
          unit: unit[task],
          basis: task === 'food' ? 'PER_PERSON' : 'PER_GROUP',
          currency: request.currency,
          status: 'DEMO',
        },
      },
    ];
  }
}
