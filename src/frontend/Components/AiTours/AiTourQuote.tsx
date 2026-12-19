import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { bookingService } from "../../services/booking.service";
import {
  Field,
  inputClass,
  money,
  panel,
  primary,
  secondary,
  shortTimestamp,
} from "./AiTourUi";
import { tourError } from "./ai-tour-api";
import type { PersonalTour } from "./ai-tour-api";

const statusLabels: Record<string, string> = {
  PENDING_REVIEW: "Đang chờ nhân viên xác minh",
  CONFIRMED: "Đã xác minh báo giá",
  EXPIRED: "Báo giá hết hiệu lực",
  REJECTED: "Yêu cầu báo giá bị từ chối",
  SUPERSEDED: "Lịch trình đã thay đổi",
};

interface Quote {
  id: string;
  version: number;
  tourVersion: number;
  status: string;
  total: number | null;
  expiresAt: string | null;
  reviewNote: string | null;
  lines: { label: string; amount: number }[];
  bookingId: number | null;
  bookingStatus: string | null;
}

export function AiTourQuote({ tour }: { tour: PersonalTour }) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const endpoint = "/ai-tours/quotes/tour/" + tour.id;

  useEffect(() => {
    let alive = true;
    if (tour.plan.demo) return;
    setLoaded(false);
    api
      .get(endpoint)
      .then(({ data }) => {
        if (alive) {
          setQuote(data.data.quote);
          setLoaded(true);
        }
      })
      .catch((err) => {
        if (alive) setError(tourError(err));
      });
    return () => {
      alive = false;
    };
  }, [endpoint, tour.version, tour.plan.demo, refresh]);

  const action = async (callback: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await callback();
    } catch (err) {
      setError(
        err instanceof Error && !("response" in err)
          ? err.message
          : tourError(err),
      );
    } finally {
      setBusy(false);
    }
  };

  const ask = () =>
    void action(async () => {
      const response = await api.post(endpoint, { version: tour.version });
      setQuote(response.data.data.quote);
    });
  const pay = (id: number) =>
    action(async () => {
      const payment = await bookingService.createPayOSPayment(id);
      window.location.assign(payment.checkoutUrl);
    });
  const book = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!quote) return;
    const data = new FormData(event.currentTarget);
    void action(async () => {
      const response = await api.post(
        "/ai-tours/quotes/" + quote.id + "/booking",
        {
          version: quote.version,
          tourVersion: tour.version,
          accepted: data.get("accepted") === "on",
          name: data.get("name"),
          email: data.get("email"),
          phone: data.get("phone"),
        },
      );
      const id = response.data.data.bookingId;
      setQuote({ ...quote, bookingId: id, bookingStatus: "pending" });
    });
  };

  if (tour.plan.demo) return null;
  const expiryPassed =
    quote?.expiresAt && Date.parse(quote.expiresAt) <= Date.now();
  const status =
    quote?.tourVersion !== tour.version
      ? "SUPERSEDED"
      : quote?.status === "CONFIRMED" && expiryPassed
        ? "EXPIRED"
        : quote?.status;
  const booked = quote?.bookingId && quote.bookingStatus !== "cancelled";

  return (
    <section className={panel} aria-label="Báo giá và đặt tour">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Báo giá và đặt tour</h2>
        <button
          className={secondary}
          type="button"
          disabled={busy}
          onClick={() => {
            setError("");
            setRefresh((count) => count + 1);
          }}
        >
          Cập nhật trạng thái
        </button>
      </div>
      <p className="my-3 text-sm text-slate-600">
        TripHeaven xác minh dịch vụ và giá trước khi gửi báo giá. Việc giữ chỗ
        với nhà cung cấp được xác nhận riêng.
      </p>
      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {quote && loaded && (
        <>
          <p className="mb-2 font-semibold" role="status">
            {statusLabels[status || ""]}
          </p>
          {quote.reviewNote && (
            <p className="mb-2 break-words text-sm text-slate-700">
              {quote.reviewNote}
            </p>
          )}
          {quote.lines.length > 0 && (
            <dl className="my-3 divide-y divide-slate-200 rounded-xl border border-slate-200 px-3 text-sm">
              {quote.lines.map((line, index) => (
                <div key={index} className="flex justify-between gap-2 py-2">
                  <dt className="min-w-0 break-words">{line.label}</dt>
                  <dd className="shrink-0">{money(line.amount)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-2 py-2 font-bold">
                <dt>Tổng báo giá</dt>
                <dd>{money(quote.total ?? 0)}</dd>
              </div>
            </dl>
          )}
          {quote.expiresAt && (
            <p className="mb-3 text-sm text-slate-600">
              Hiệu lực đến {shortTimestamp(quote.expiresAt)}
            </p>
          )}
        </>
      )}
      {booked && (
        <>
          <p className="mb-3 text-sm">
            Đơn đặt tour #{quote!.bookingId} đã được lưu.
          </p>
          <div className="flex flex-wrap gap-2">
            {quote?.bookingStatus === "pending" && status === "CONFIRMED" && (
              <button
                type="button"
                className={primary}
                disabled={busy}
                onClick={() => void pay(quote.bookingId!)}
              >
                Thanh toán qua payOS
              </button>
            )}
            <Link to="/my-bookings" className={secondary}>
              Xem đơn hàng
            </Link>
          </div>
        </>
      )}
      {loaded &&
        !booked &&
        (!quote ||
          !["PENDING_REVIEW", "CONFIRMED"].includes(status || "") ||
          quote.bookingStatus === "cancelled") && (
          <button
            type="button"
            className={primary}
            disabled={busy}
            onClick={ask}
          >
            Yêu cầu báo giá
          </button>
        )}
      {loaded && quote && !quote.bookingId && status === "CONFIRMED" && (
        <form onSubmit={book} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Họ tên người liên hệ">
            <input
              name="name"
              maxLength={140}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              name="email"
              maxLength={220}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Số điện thoại">
            <input
              type="tel"
              name="phone"
              maxLength={20}
              required
              className={inputClass}
            />
          </Field>
          <label className="flex items-start gap-2 self-center text-sm sm:col-span-2">
            <input
              type="checkbox"
              name="accepted"
              required
              className="mt-1 accent-main"
            />
            Tôi chấp nhận các dịch vụ và tổng tiền trong báo giá.
          </label>
          <button type="submit" disabled={busy} className={primary + " w-fit"}>
            Tạo đơn đặt tour
          </button>
        </form>
      )}
    </section>
  );
}
