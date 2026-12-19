import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  faArrowRight,
  faLocationDot,
  faRoute,
  faWallet,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useAuth } from "../../context/AuthContext";
import destinationService from "../../services/destination.service";
import type { DestinationType } from "../../types/detination.types";
import photo from "../../assets/images/destinations-1-3.jpg";
import Banner from "../All/Banner";

export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-main px-5 py-2.5 font-bold text-slate-950 transition hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-main disabled:cursor-not-allowed disabled:opacity-50";
export const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-medium text-slate-800 transition hover:border-main hover:bg-main/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-main disabled:opacity-50";
export const inputClass =
  "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-950 focus:border-main focus:outline-none focus:ring-2 focus:ring-main/30";
export const panel = "rounded-3xl border border-slate-200 bg-white p-5 sm:p-7";
export const money = (amount: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
export const shortDate = (date: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
export const shortTimestamp = (date: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(date));
export const cover = photo;
export const categoryNames = {
  flight: "Chuyến bay",
  hotel: "Lưu trú",
  food: "Ăn uống",
  transport: "Di chuyển",
  activity: "Tham quan và hoạt động",
  reserve: "Dự phòng",
} as const;

export function TourShell({
  children,
  banner,
}: {
  children: ReactNode;
  banner?: ReactNode;
}) {
  return (
    <div className="min-h-[60vh] bg-slate-50 font-sans text-slate-950">
      {banner}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
        {children}
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      {children}
      {hint && (
        <small className="mt-1 block text-xs font-normal leading-5 text-slate-600">
          {hint}
        </small>
      )}
    </label>
  );
}

export function TourLogin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user) return <>{children}</>;
  return (
    <TourShell>
      <section className={panel}>
        <h1 className="text-2xl font-bold">Đăng nhập để xem tour cá nhân</h1>
        <p className="my-4 text-slate-600">
          Kế hoạch và yêu cầu tạo tour được lưu trong tài khoản TripHeaven của
          bạn.
        </p>
        <Link to="/login" className={primary}>
          Đăng nhập
        </Link>
      </section>
    </TourShell>
  );
}

export function useDestinations() {
  const [items, setItems] = useState<DestinationType[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    destinationService
      .getAllDestinations()
      .then((data) => {
        if (active) setItems(data);
      })
      .catch(() => {
        if (active) setError("Chưa thể tải danh sách điểm đến.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  return {
    items,
    error,
    loading,
    reload: () => setRetry((value) => value + 1),
  };
}

const steps = [
  {
    icon: faLocationDot,
    title: "Chọn nơi bạn muốn đến",
    description:
      "Chia sẻ ngày đi, bạn đồng hành, ngân sách và những trải nghiệm bạn mong chờ.",
  },
  {
    icon: faRoute,
    title: "Xem lịch trình theo ngày",
    description:
      "Các nhóm AI tìm điểm tham quan, lưu trú và phương tiện theo yêu cầu của bạn.",
  },
  {
    icon: faWallet,
    title: "Điều chỉnh và lưu",
    description:
      "Thay đổi hoạt động, xem các khoản có giá và lưu chuyến đi trong tài khoản.",
  },
];
export function AiTourLanding() {
  const { items, error, loading } = useDestinations();

  return (
    <TourShell
      banner={
        <Banner
          text1="Tạo tour với AI"
          text2="Tour"
          text3="Trang chủ"
          link1="/"
          link2="/destination"
        />
      }
    >
      <section className="grid overflow-hidden rounded-3xl border border-main/20 bg-white lg:grid-cols-[1fr_1.15fr]">
        <div className="flex flex-col justify-center p-6 sm:p-12 lg:py-16">
          <h2 className="max-w-xl text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl">
            Lên lịch chuyến đi theo cách của bạn
          </h2>
          <p className="my-6 max-w-md text-base leading-7 text-slate-600">
            Chọn nơi đến, nhịp độ và ngân sách. TripHeaven giúp bạn lên lịch
            từng ngày và kiểm tra các khoản chi theo dữ liệu có nguồn.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/ai-tours/new" className={primary}>
              Bắt đầu tạo tour <FontAwesomeIcon icon={faArrowRight} />
            </Link>
            <Link to="/my-ai-tours" className={secondary}>
              Tour của tôi
            </Link>
          </div>
        </div>
        <img
          src={cover}
          alt="Phong cảnh điểm đến du lịch"
          className="h-56 w-full object-cover sm:h-72 lg:h-full lg:min-h-[400px]"
        />
      </section>
      <section className="mt-12" aria-labelledby="suggested-places">
        <h2 id="suggested-places" className="text-2xl font-bold">
          Điểm đến gợi ý
        </h2>
        {loading && (
          <p role="status" className="mt-4 text-slate-600">
            Đang tải điểm đến…
          </p>
        )}
        {(error || (!loading && !items.length)) && (
          <p className="mt-4 text-slate-600">
            {error || "Danh mục chưa có điểm đến để gợi ý."}
          </p>
        )}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.slice(0, 4).map((item) => (
            <Link
              key={item.destination_id}
              to={"/ai-tours/new?destination=" + item.destination_id}
              className="group overflow-hidden rounded-2xl border border-slate-200 bg-white focus-visible:outline-main"
            >
              {item.thumbnail_url && (
                <img
                  src={item.thumbnail_url}
                  alt=""
                  loading="lazy"
                  className="h-36 w-full object-cover transition motion-safe:group-hover:scale-105"
                />
              )}
              <div className="flex items-center justify-between gap-2 p-4 font-bold group-hover:text-slate-700">
                {item.name}{" "}
                <FontAwesomeIcon icon={faArrowRight} className="text-sm" />
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section
        className="mt-10 grid gap-5 rounded-3xl border border-slate-200 bg-white p-6 md:grid-cols-3 sm:p-8"
        aria-label="Các bước lên lịch"
      >
        {steps.map((step) => (
          <div key={step.title}>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-secondary/30">
              <FontAwesomeIcon icon={step.icon} />
            </div>
            <h2 className="font-bold">{step.title}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {step.description}
            </p>
          </div>
        ))}
      </section>
    </TourShell>
  );
}
