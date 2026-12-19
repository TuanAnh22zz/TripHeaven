import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import Banner from "../All/Banner";
import { conversationApi, tourApi, tourError } from "./ai-tour-api";
import type { TourConversation, TripDraft, TourConfig } from "./ai-tour-api";
import {
  Field,
  TourShell,
  categoryNames,
  inputClass,
  money,
  panel,
  primary,
  secondary,
  shortDate,
  useDestinations,
} from "./AiTourUi";
import { vehicle } from "./AiTourFormParts";

const welcome =
  "Bạn muốn đi đâu và đi cùng ai? Cứ kể những gì bạn đã biết về chuyến đi. Mình sẽ hỏi thêm phần còn thiếu.";

function Summary({
  state,
  destinations,
}: {
  state: TourConversation | null;
  destinations: ReturnType<typeof useDestinations>["items"];
}) {
  const draft: TripDraft = state?.draft || {};
  const request = state?.request;
  const rows: [string, ReactNode][] = [];
  if (draft.departure) rows.push(["Khởi hành", draft.departure]);
  if (draft.destinationIds?.length) {
    rows.push([
      "Điểm đến",
      draft.destinationIds
        .map(
          (id) =>
            destinations.find((place) => place.destination_id === id)?.name ||
            "",
        )
        .filter(Boolean)
        .join(", ") || "Đã chọn từ danh mục",
    ]);
  } else if (draft.suggestDestination)
    rows.push(["Điểm đến", "Nhờ trợ lý gợi ý"]);
  if (draft.startDate) rows.push(["Ngày đi", shortDate(draft.startDate)]);
  if (request?.endDate || draft.endDate)
    rows.push(["Ngày về", shortDate(request?.endDate || draft.endDate!)]);
  if (request?.durationDays || draft.durationDays)
    rows.push([
      "Thời lượng",
      (request?.durationDays || draft.durationDays) + " ngày",
    ]);
  if (draft.adults)
    rows.push([
      "Số khách",
      draft.adults +
        " người lớn" +
        (draft.children === undefined
          ? " · chưa rõ số trẻ em"
          : " · " + draft.children + " trẻ em"),
    ]);
  if (draft.budgetAmount)
    rows.push([
      "Ngân sách",
      money(draft.budgetAmount) +
        (draft.budgetBasis === "PER_PERSON"
          ? " mỗi người"
          : draft.budgetBasis === "TOTAL_GROUP"
            ? " cả nhóm"
            : " · chưa rõ cách tính"),
    ]);
  if (request && draft.budgetBasis === "PER_PERSON")
    rows.push(["Ngân sách nhóm", money(request.totalBudget)]);
  if (draft.transport) rows.push(["Phương tiện", vehicle[draft.transport]]);
  if (draft.lodging !== undefined)
    rows.push([
      "Lưu trú",
      draft.lodging
        ? draft.rooms
          ? draft.rooms + " phòng"
          : "Cần tìm chỗ ở"
        : "Không cần",
    ]);
  if (draft.preferences?.length)
    rows.push(["Sở thích", draft.preferences.join(", ")]);
  if (draft.notes) rows.push(["Yêu cầu riêng", draft.notes]);
  if (request?.includedCosts.length)
    rows.push([
      "Gồm chi phí",
      request.includedCosts.map((item) => categoryNames[item]).join(", "),
    ]);
  return rows.length ? (
    <dl className="grid gap-3 text-sm">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="border-b border-slate-100 pb-2 last:border-0"
        >
          <dt className="text-slate-600">{label}</dt>
          <dd className="break-words font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <p className="text-sm text-slate-600">
      Thông tin chuyến đi sẽ xuất hiện khi bạn trò chuyện.
    </p>
  );
}

function DraftFields({
  draft,
  destinations,
}: {
  draft: TripDraft;
  destinations: ReturnType<typeof useDestinations>["items"];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nơi khởi hành">
        <input
          name="departure"
          defaultValue={draft.departure}
          maxLength={100}
          className={inputClass}
        />
      </Field>
      <Field label="Điểm đến">
        <select
          name="destination"
          multiple
          size={4}
          className={inputClass}
          defaultValue={
            draft.suggestDestination
              ? ["suggest"]
              : draft.destinationIds?.map(String) || []
          }
        >
          <option value="suggest">Nhờ trợ lý gợi ý</option>
          {destinations.map((place) => (
            <option key={place.destination_id} value={place.destination_id}>
              {place.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Ngày đi">
        <input
          type="date"
          name="startDate"
          defaultValue={draft.startDate}
          className={inputClass}
        />
      </Field>
      <Field label="Ngày về">
        <input
          type="date"
          name="endDate"
          defaultValue={draft.endDate}
          className={inputClass}
        />
      </Field>
      <Field label="Số ngày nếu chưa chọn ngày về">
        <input
          type="number"
          min="1"
          max="30"
          name="durationDays"
          defaultValue={draft.durationDays}
          className={inputClass}
        />
      </Field>
      <Field label="Số người lớn">
        <input
          type="number"
          min="1"
          max="30"
          name="adults"
          defaultValue={draft.adults}
          className={inputClass}
        />
      </Field>
      <Field label="Số trẻ em">
        <input
          type="number"
          min="0"
          max="30"
          name="children"
          defaultValue={draft.children}
          className={inputClass}
        />
      </Field>
      <Field label="Tuổi trẻ em, cách nhau bằng dấu phẩy">
        <input
          name="childAges"
          defaultValue={draft.childAges?.join(", ")}
          className={inputClass}
        />
      </Field>
      <Field label="Ngân sách (VND)">
        <input
          type="number"
          min="1"
          max="1000000000"
          name="budgetAmount"
          defaultValue={draft.budgetAmount}
          className={inputClass}
        />
      </Field>
      <Field label="Cách tính ngân sách">
        <select
          name="budgetBasis"
          defaultValue={draft.budgetBasis || ""}
          className={inputClass}
        >
          <option value="">Chưa chọn</option>
          <option value="PER_PERSON">Mỗi người</option>
          <option value="TOTAL_GROUP">Cả nhóm</option>
        </select>
      </Field>
      <Field label="Phương tiện">
        <select
          name="transport"
          defaultValue={draft.transport || ""}
          className={inputClass}
        >
          <option value="">Chưa chọn</option>
          {Object.entries(vehicle).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Lưu trú">
        <select
          name="lodging"
          defaultValue={
            draft.lodging === undefined ? "" : String(draft.lodging)
          }
          className={inputClass}
        >
          <option value="">Chưa chọn</option>
          <option value="true">Cần tìm chỗ ở</option>
          <option value="false">Không cần</option>
        </select>
      </Field>
      <Field label="Số phòng">
        <input
          type="number"
          min="1"
          max="30"
          name="rooms"
          defaultValue={draft.rooms}
          className={inputClass}
        />
      </Field>
      <Field label="Tối đa khách mỗi phòng">
        <input
          type="number"
          min="1"
          max="30"
          name="guestsPerRoom"
          defaultValue={draft.guestsPerRoom}
          className={inputClass}
        />
      </Field>
    </div>
  );
}

export function AiTourConversation() {
  const { user, isLoading } = useAuth();
  return (
    <ConversationWorkspace
      key={user?.user_id ?? "guest"}
      signedIn={Boolean(user)}
      authLoading={isLoading}
    />
  );
}

function ConversationWorkspace({
  signedIn,
  authLoading,
}: {
  signedIn: boolean;
  authLoading: boolean;
}) {
  const { items, loading: loadingDestinations } = useDestinations();
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState<TourConversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<TourConfig | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [retryLoad, setRetryLoad] = useState(0);
  const requestRef = useRef<
    | { version: number; id: string; message: string; conversation: string }
    | undefined
  >(undefined);
  const lock = useRef(false);
  const history = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const selectedConversation = params.get("conversation");
  const selectedDestination = Number(params.get("destination"));

  useEffect(() => {
    let active = true;
    tourApi
      .config()
      .then((value) => {
        if (active) setConfig(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!signedIn) return;
    if (selectedDestination && !selectedConversation) {
      setLoading(false);
      setState(null);
      return;
    }
    setLoading(true);
    setError("");
    const request = selectedConversation
      ? conversationApi.get(selectedConversation)
      : conversationApi.latest();
    request
      .then((next) => {
        if (active) setState(next);
      })
      .catch((err) => {
        if (active) setError(tourError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [signedIn, selectedConversation, selectedDestination, retryLoad]);

  useEffect(() => {
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [state?.messages.length, pending]);

  const act = async (action: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(tourError(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const setCurrent = (next: TourConversation) => {
    setState(next);
    if (next.id !== selectedConversation)
      setParams({ conversation: next.id }, { replace: true });
  };

  const send = (text: string) => {
    const content = text.trim();
    if (!content) return;
    void act(async () => {
      setPending(content);
      try {
        const current =
          state ||
          (await conversationApi.create(
            selectedDestination
              ? { destinationIds: [selectedDestination] }
              : {},
          ));
        if (!state) setState(current);
        const previous = requestRef.current;
        if (
          !previous ||
          previous.message !== content ||
          previous.version !== current.version ||
          previous.conversation !== current.id
        ) {
          requestRef.current = {
            version: current.version,
            id: crypto.randomUUID(),
            message: content,
            conversation: current.id,
          };
        }
        const next = await conversationApi.send(
          current,
          content,
          requestRef.current!.id,
        );
        setCurrent(next);
        setMessage("");
        requestRef.current = undefined;
      } finally {
        setPending("");
      }
    });
  };

  const saveDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const patch: Record<string, unknown> = {};
    const keys = [
      "departure",
      "startDate",
      "endDate",
      "budgetBasis",
      "transport",
    ];
    keys.forEach((key) => {
      patch[key] = data.get(key) || null;
    });
    [
      "adults",
      "children",
      "budgetAmount",
      "durationDays",
      "rooms",
      "guestsPerRoom",
    ].forEach((key) => {
      patch[key] = data.get(key) ? Number(data.get(key)) : null;
    });
    const destinations = data.getAll("destination");
    patch.suggestDestination = destinations.includes("suggest");
    patch.destinationIds = patch.suggestDestination
      ? []
      : destinations.map(Number);
    patch.lodging = data.get("lodging") ? data.get("lodging") === "true" : null;
    const ages = String(data.get("childAges") || "").trim();
    patch.childAges = ages
      ? ages.split(",").map((value) => (value.trim() ? Number(value) : NaN))
      : [];
    void act(async () => {
      const current = state || (await conversationApi.create());
      if (!state) setState(current);
      setCurrent(await conversationApi.patch(current, patch));
      setEditing(false);
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(message);
  };
  const canTalk = signedIn && !loading && !busy && !state?.jobId;
  const summary = <Summary state={state} destinations={items} />;

  return (
    <TourShell
      banner={
        <Banner
          text1="Trợ lý lên lịch chuyến đi"
          text2="Tạo tour với AI"
          text3="Trang chủ"
          link1="/"
          link2="/ai-tours"
        />
      }
    >
      {authLoading ? (
        <p role="status" className={panel}>
          Đang kiểm tra đăng nhập…
        </p>
      ) : !signedIn ? (
        <section className={panel}>
          <h2 className="text-xl font-bold">Đăng nhập để bắt đầu hội thoại</h2>
          <p className="mb-4 mt-2 text-sm text-slate-600">
            Bạn có thể mở lại hội thoại đã lưu trong tài khoản TripHeaven.
          </p>
          <Link to="/login" className={primary}>
            Đăng nhập
          </Link>
        </section>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
          <section className={panel + " flex min-w-0 flex-col"}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Lên lịch cùng TripHeaven</h2>
              <Link
                className="text-sm font-semibold text-main underline"
                to="/my-ai-tours"
              >
                Tour của tôi
              </Link>
            </div>
            {config?.demo && (
              <p className="mb-3 rounded-lg bg-secondary/25 p-3 text-sm">
                Hệ thống đang ở chế độ minh họa.
              </p>
            )}
            <details className="mb-3 rounded-xl border border-slate-200 p-3 lg:hidden">
              <summary className="cursor-pointer font-semibold">
                Tóm tắt chuyến đi
              </summary>
              <div className="mt-3">{summary}</div>
            </details>
            <div
              ref={history}
              role="log"
              aria-label="Lịch sử hội thoại"
              className="min-h-64 flex-1 space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-3 sm:max-h-[31rem]"
            >
              <p className="max-w-[90%] rounded-xl border border-slate-200 bg-white p-3 text-sm">
                {welcome}
              </p>
              {state?.messages.map((item) => (
                <p
                  key={item.id}
                  className={
                    "max-w-[90%] whitespace-pre-wrap break-words rounded-xl p-3 text-sm " +
                    (item.role === "user"
                      ? "ml-auto bg-main/15"
                      : "border border-slate-200 bg-white")
                  }
                >
                  <span className="sr-only">
                    {item.role === "user" ? "Bạn: " : "TripHeaven: "}
                  </span>
                  {item.content}
                </p>
              ))}
              {pending && (
                <p className="ml-auto max-w-[90%] break-words rounded-xl bg-main/15 p-3 text-sm">
                  {pending}
                </p>
              )}
              {(loading || pending) && (
                <p role="status" className="text-sm text-slate-600">
                  {loading ? "Đang tải hội thoại…" : "TripHeaven đang trả lời…"}
                </p>
              )}
            </div>
            {state?.prompt && !state.jobId && (
              <p className="mt-3 text-sm text-slate-600">{state.prompt}</p>
            )}
            {state?.suggestions.length && canTalk ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {state.suggestions.map((option) => (
                  <button
                    type="button"
                    key={option}
                    className="rounded-full border border-main px-3 py-1.5 text-sm hover:bg-main/10"
                    onClick={() => send(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            ) : null}
            {error && (
              <div
                role="alert"
                className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900"
              >
                {error}{" "}
                <button
                  type="button"
                  className="font-bold underline"
                  onClick={() => setRetryLoad((count) => count + 1)}
                >
                  Tải lại
                </button>
              </div>
            )}
            {!state?.jobId && (
              <form className="mt-3 flex items-end gap-2" onSubmit={submit}>
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Nhập tin nhắn</span>
                  <textarea
                    rows={2}
                    maxLength={1200}
                    disabled={!canTalk}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Kể mình nghe về chuyến đi của bạn…"
                    className={inputClass + " resize-y"}
                  />
                </label>
                <button
                  className={primary}
                  disabled={!canTalk || !message.trim()}
                >
                  Gửi
                </button>
              </form>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {!state?.jobId && (
                <button
                  type="button"
                  className={secondary}
                  disabled={busy || loading || loadingDestinations}
                  onClick={() => setEditing((value) => !value)}
                >
                  {editing ? "Đóng phần chỉnh sửa" : "Chỉnh thông tin"}
                </button>
              )}
              {state?.ready && !editing && (
                <button
                  className={primary}
                  type="button"
                  disabled={!canTalk || config?.configured === false}
                  onClick={() =>
                    void act(async () =>
                      navigate(
                        "/ai-tours/jobs/" +
                          (await conversationApi.confirm(state)).jobId,
                      ),
                    )
                  }
                >
                  Xác nhận tạo tour
                </button>
              )}
              {state?.jobId && (
                <Link className={primary} to={"/ai-tours/jobs/" + state.jobId}>
                  Xem tiến trình
                </Link>
              )}
              {state && (
                <button
                  type="button"
                  disabled={busy}
                  className="px-2 text-sm text-slate-700 underline"
                  onClick={() => {
                    if (window.confirm("Xóa hội thoại này?"))
                      void act(async () => {
                        await conversationApi.remove(state.id);
                        setState(null);
                        setParams({}, { replace: true });
                      });
                  }}
                >
                  Xóa hội thoại
                </button>
              )}
            </div>
            {editing && !state?.jobId && (
              <form
                key={state?.version || 0}
                className="mt-4 border-t border-slate-200 pt-4"
                onSubmit={saveDraft}
              >
                <DraftFields
                  draft={
                    state?.draft || {
                      destinationIds: selectedDestination
                        ? [selectedDestination]
                        : [],
                    }
                  }
                  destinations={items}
                />
                <button className={primary + " mt-3"} disabled={busy}>
                  Lưu thông tin
                </button>
              </form>
            )}
          </section>
          <aside
            className={panel + " hidden self-start lg:block"}
            aria-label="Tóm tắt chuyến đi"
          >
            <h2 className="mb-3 text-xl font-bold">Tóm tắt chuyến đi</h2>
            {summary}
          </aside>
        </div>
      )}
    </TourShell>
  );
}
