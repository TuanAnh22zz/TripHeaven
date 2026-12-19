import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { trackWork } from './ai-tour-progress';
import type { TourPlan, TourRequest } from './ai-tour.contract';

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

@Injectable()
export class AiTourRouteService {
  constructor(private readonly config: ConfigService) {}

  async verify(plan: TourPlan, request: TourRequest) {
    const routeChecks: NonNullable<TourPlan['routeChecks']> = [];
    const routeWarnings: string[] = [];
    if (plan.demo) return { routeChecks, routeWarnings };
    const pairs = plan.itinerary.flatMap((day) =>
      day.activities.slice(1).map((next, index) => ({
        date: day.date,
        previous: day.activities[index],
        next,
      })),
    );
    if (!pairs.length) return { routeChecks, routeWarnings };

    const key = this.config.get<string>('AI_TOUR_GOOGLE_ROUTES_KEY')?.trim();
    const localTransport = request.localTransport.toLowerCase();
    const driving =
      /xe cá nhân|taxi|xe thuê/.test(localTransport) ||
      (!localTransport && request.transport === 'CAR');
    if (!key || !driving) {
      routeWarnings.push(
        'Các chặng giữa hoạt động chưa được đối chiếu tuyến đường theo phương tiện của bạn.',
      );
      return { routeChecks, routeWarnings };
    }
    const eligible = pairs.filter(
      ({ previous, next }) =>
        previous.source?.coordinates &&
        next.source?.coordinates &&
        previous.source.destinationId === next.source.destinationId &&
        !/\b(?:cano|ferry|boat)\b|tàu|phà|đảo/i.test(
          previous.title + ' ' + next.title,
        ),
    );
    const results = await Promise.all(
      eligible.slice(0, 4).map(async ({ date, previous, next }) => {
        const point = (coordinates: { lat: number; lng: number }) => ({
          location: {
            latLng: { latitude: coordinates.lat, longitude: coordinates.lng },
          },
        });
        try {
          trackWork('providerRequests');
          const { data } = await axios.post(
            'https://routes.googleapis.com/directions/v2:computeRoutes',
            {
              origin: point(previous.source!.coordinates!),
              destination: point(next.source!.coordinates!),
              travelMode: 'DRIVE',
              routeModifiers: { avoidFerries: true },
              routingPreference: 'TRAFFIC_UNAWARE',
            },
            {
              timeout: 4500,
              maxContentLength: 12000,
              maxRedirects: 0,
              headers: {
                'X-Goog-Api-Key': key,
                'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
              },
            },
          );
          const route = data?.routes?.[0];
          if (
            typeof route?.distanceMeters !== 'number' ||
            route.distanceMeters < 0 ||
            typeof route.duration !== 'string' ||
            !/^\d+(\.\d+)?s$/.test(route.duration)
          )
            return null;
          const travelMinutes = Math.ceil(
            Number(route.duration.slice(0, -1)) / 60,
          );
          return {
            date,
            from: previous.title,
            to: next.title,
            distanceKm: route.distanceMeters / 1000,
            travelMinutes,
            gapMinutes: minutes(next.start) - minutes(previous.end),
          };
        } catch {
          return null;
        }
      }),
    );
    routeChecks.push(
      ...results.filter((route): route is NonNullable<typeof route> =>
        Boolean(route),
      ),
    );
    if (routeChecks.length < pairs.length)
      routeWarnings.push(
        'Một số chặng chưa có thời gian di chuyển được kiểm tra. Xác nhận riêng khi đi tàu, phà hoặc thiếu tọa độ.',
      );
    for (const route of routeChecks) {
      if (route.travelMinutes > route.gapMinutes)
        routeWarnings.push(
          route.date +
            ' · ' +
            route.from +
            ' → ' +
            route.to +
            ' cần khoảng ' +
            route.travelMinutes +
            ' phút, lịch chỉ có ' +
            route.gapMinutes +
            ' phút.',
        );
    }
    return { routeChecks, routeWarnings };
  }
}
