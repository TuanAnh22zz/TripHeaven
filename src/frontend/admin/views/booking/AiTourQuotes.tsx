import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type {
  TourPlan,
  TourRequest,
} from "../../../../backend/src/modules/ai-tours/ai-tour.contract";
import {
  AdminTable,
  ListState,
  Notice,
  PageHeading,
  Status,
} from "../../components/AdminUI";
import { adminApi } from "../../services/admin-api";
import {
  categoryNames,
  shortTimestamp,
} from "../../../Components/AiTours/AiTourUi";

const statuses = {
  PENDING_REVIEW: "Chờ xác minh",
  CONFIRMED: "Đã duyệt",
  REJECTED: "Từ chối",
  EXPIRED: "Hết hạn",
  SUPERSEDED: "Lịch trình đã đổi",
};
type Row = {
  id: string;
  tourTitle: string;
  version: number;
  tourVersion: number;
  status: string;
  createdAt: string;
};
type Detail = {
  quote: Row & {
    reviewNote?: string;
    lines: Array<{ label: string; amount: number; evidence: string }>;
    audit: Array<{ action: string; actor: number; at: string }>;
  };
  status: string;
  request: TourRequest;
  plan: TourPlan;
  booking: number | null;
};
const endpoint = "/admin/ai-tour-quotes";

export default function AiTourQuotes() {
  const [status, setStatus] = useState("PENDING_REVIEW");
  const [rows, setRows] = useState<Row[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const linkedQuote = params.get("quote");
  const message = (err: unknown) =>
    (err as { response?: { data?: { message?: string } } })?.response?.data
      ?.message || "Không thể xử lý yêu cầu.";

  useEffect(() => {
    let alive = true;
    setLoading(true);
    adminApi
      .get(endpoint, { params: { status } })
      .then(({ data }) => {
        if (alive) {
          setRows(data.data);
          setError("");
        }
      })
      .catch((err) => {
        if (alive) setError(message(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [status, reload]);

  useEffect(() => {
    if (!linkedQuote) return;
    const controller = new AbortController();
    setBusy(true);
    adminApi
      .get(endpoint + "/" + encodeURIComponent(linkedQuote), {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setDetail(data.data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(message(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [linkedQuote]);

  const open = async (id: string) => {
    setError("");
    setBusy(true);
    try {
      setDetail((await adminApi.get(endpoint + "/" + id)).data.data);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };
  const selectedServices = detail?.plan.selectedServices || [];
  const lineInputs = [
    ...selectedServices.map((service) => ({
      category: service.task,
      serviceRef: service.ref,
      label: service.name,
    })),
    ...(detail?.request.includedCosts || [])
      .filter(
        (category) =>
          !selectedServices.some((service) => service.task === category),
      )
      .map((category) => ({
        category,
        serviceRef: "",
        label: categoryNames[category],
      })),
  ];

  const review = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || busy) return;
    const data = new FormData(event.currentTarget);
    const decision = data.get("decision");
    const lines = [
      ...lineInputs,
      { category: "tax", serviceRef: "", label: "Thuế và phí" },
      {
        category: "service_fee",
        serviceRef: "",
        label: "Phí dịch vụ TripHeaven",
      },
    ].flatMap((item, index) => {
      const amount = data.get("amount-" + index);
      return index < lineInputs.length || amount !== ""
        ? [
            {
              ...item,
              amount: amount === "" ? null : Number(amount),
              evidence: data.get("evidence-" + index),
            },
          ]
        : [];
    });
    setBusy(true);
    setError("");
    try {
      await adminApi.post(endpoint + "/" + detail.quote.id + "/review", {
        action: decision,
        version: detail.quote.version,
        note: data.get("note"),
        expiresAt: data.get("expiresAt")
          ? data.get("expiresAt") + ":00+07:00"
          : undefined,
        verified: data.get("verified") === "on",
        lines,
      });
      await open(detail.quote.id);
      setReload((value) => value + 1);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-workspace">
      <PageHeading
        title="Yêu cầu tour AI"
        description="Xem lịch trình, đối chiếu nguồn dịch vụ và duyệt báo giá."
      />
      {error && <Notice error>{error}</Notice>}
      <section className="admin-panel p-3">
        <label>
          Trạng thái{" "}
          <select
            className="admin-field"
            value={status}
            onChange={(event) => {
              setDetail(null);
              setStatus(event.target.value);
            }}
          >
            {["PENDING_REVIEW", "CONFIRMED", "REJECTED"].map((value) => (
              <option key={value} value={value}>
                {statuses[value as keyof typeof statuses]}
              </option>
            ))}
          </select>
        </label>
        {loading || !rows.length ? (
          <ListState
            loading={loading}
            empty="Chưa có yêu cầu trong nhóm này."
          />
        ) : (
          <AdminTable
            label="Yêu cầu tour AI"
            headings={["Lịch trình", "Phiên bản", "Trạng thái", "Yêu cầu ngày"]}
          >
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <button
                    className="admin-button"
                    type="button"
                    disabled={busy}
                    onClick={() => void open(row.id)}
                  >
                    {row.tourTitle}
                  </button>
                </td>
                <td>#{row.version}</td>
                <td>
                  <Status value={row.status} labels={statuses} />
                </td>
                <td>{shortTimestamp(row.createdAt)}</td>
              </tr>
            ))}
          </AdminTable>
        )}
      </section>
      {detail && (
        <section
          key={detail.quote.id + detail.status}
          className="admin-panel mt-3 space-y-4 p-3"
        >
          <h2 className="text-xl font-bold">{detail.quote.tourTitle}</h2>
          <p>
            <Status value={detail.status} labels={statuses} /> ·{" "}
            {detail.request.startDate} – {detail.request.endDate} ·{" "}
            {detail.request.adults + detail.request.children} khách
          </p>
          {detail.booking && (
            <Link to={"/admin/manage-bookings/" + detail.booking}>
              Xem đơn và trạng thái thanh toán #{detail.booking}
            </Link>
          )}
          <details open>
            <summary>Lịch trình và nguồn</summary>
            <ul>
              {detail.plan.itinerary.map((day) => (
                <li key={day.date}>
                  <strong>{day.date}</strong>
                  <ul>
                    {day.activities.map((activity) => (
                      <li key={activity.id}>
                        {activity.start} · {activity.title}{" "}
                        {activity.source && "· " + activity.source.source}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            {selectedServices.map((service) => (
              <p key={service.ref} className="break-words">
                {service.name} · {service.source} · {service.detail}
                {service.url?.startsWith("https://") && (
                  <>
                    {" "}
                    ·{" "}
                    <a href={service.url} target="_blank" rel="noreferrer">
                      Xem nguồn
                    </a>
                  </>
                )}
              </p>
            ))}
          </details>
          {detail.status === "PENDING_REVIEW" && (
            <form onSubmit={review} className="space-y-3">
              <label className="block">
                Quyết định
                <select name="decision" className="admin-field">
                  <option value="confirm">Duyệt báo giá</option>
                  <option value="reject">Từ chối</option>
                </select>
              </label>
              <p className="text-sm">
                Điền tổng tiền của mỗi dịch vụ cho cả nhóm. Nếu dịch vụ miễn
                phí, nhập 0 và ghi căn cứ.
              </p>
              {[
                ...lineInputs,
                { category: "tax", label: "Thuế và phí (nếu tách riêng)" },
                {
                  category: "service_fee",
                  label: "Phí dịch vụ (nếu cấu hình)",
                },
              ].map((item, index) => (
                <fieldset
                  className="grid gap-2 rounded-xl border p-2 sm:grid-cols-2"
                  key={index}
                >
                  <legend className="text-sm font-semibold">
                    {item.label}
                  </legend>
                  <label>
                    Số tiền (VND)
                    <input
                      className="admin-field"
                      name={"amount-" + index}
                      type="number"
                      min="0"
                      max="1000000000"
                    />
                  </label>
                  <label>
                    Căn cứ giá và khả năng cung cấp
                    <input
                      name={"evidence-" + index}
                      className="admin-field"
                      maxLength={400}
                    />
                  </label>
                </fieldset>
              ))}
              <label className="block">
                Hiệu lực đến (giờ Việt Nam)
                <input
                  type="datetime-local"
                  name="expiresAt"
                  className="admin-field"
                />
              </label>
              <label className="block">
                Ghi chú gửi khách
                <textarea
                  className="admin-field"
                  name="note"
                  required
                  maxLength={500}
                />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="verified" /> Tôi đã xác minh giá,
                thuế phí, sức chứa và ngày phục vụ.
              </label>
              <button
                className="admin-button admin-button-primary"
                disabled={busy}
              >
                Lưu quyết định
              </button>
            </form>
          )}
          {detail.quote.reviewNote && <p>{detail.quote.reviewNote}</p>}
          {detail.quote.lines.map((line, index) => (
            <p key={index}>
              {line.label} · {line.amount.toLocaleString("vi-VN")} ₫ ·{" "}
              {line.evidence}
            </p>
          ))}
          <details>
            <summary>Lịch sử xử lý</summary>
            <ul>
              {detail.quote.audit.map((event, index) => (
                <li key={index}>
                  {shortTimestamp(event.at)} · {event.action} · #{event.actor}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  );
}
