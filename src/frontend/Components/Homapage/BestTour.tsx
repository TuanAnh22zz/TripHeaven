import { memo, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClock, faMap } from "@fortawesome/free-regular-svg-icons";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import LayoutContainer from "../All/LayoutContainer";
import useAnimationScroll from "../../hook/Animation/useAnimationScroll";
import Background from "../../assets/images/Destination/Bg.png";
import fallbackImage from "../../assets/images/Destination/10-900x490.jpg";
import tourService from "../../services/tour.service";
import type { Tour } from "../../types/tour.types";
import { getDiscountedPrice } from "../../utils/price";
import Button from "../All/Button";

const formatPrice = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

function TourCard({ tour }: { tour: Tour }) {
  const link = "/trip/" + tour.tour_id;
  const prices = (tour.price_options ?? [])
    .map(({ price }) => Number(price))
    .filter((price) => Number.isFinite(price) && price > 0);
  const priceLabel = prices.length
    ? "Từ " +
      formatPrice.format(
        getDiscountedPrice(Math.min(...prices), tour.discount_percent),
      )
    : "Liên hệ";
  const location =
    tour.destinations?.map(({ name }) => name).join(", ") || tour.journey;
  const image =
    tour.main_image_url ||
    tour.destinations?.[0]?.thumbnail_url ||
    fallbackImage;

  return (
    <article className="flex h-full flex-col rounded-[10px] bg-white drop-shadow-lg">
      <Link
        to={link}
        aria-label={tour.name}
        className="block overflow-hidden rounded-[10px]"
      >
        <img
          src={image}
          alt=""
          loading="lazy"
          className="h-[251px] w-full object-cover transition-transform duration-500 motion-safe:hover:scale-105"
          onError={(event) => {
            if (event.currentTarget.getAttribute("src") !== fallbackImage) {
              event.currentTarget.src = fallbackImage;
            }
          }}
        />
      </Link>
      <div className="flex flex-1 flex-col px-[15px] pb-5 pt-[30px]">
        <Link
          to={link}
          title={tour.name}
          className="line-clamp-2 min-h-[2.5em] text-[18px] font-bold leading-tight transition hover:text-main"
        >
          {tour.name}
        </Link>
        <div className="mb-[30px] mt-[25px] grid grid-cols-2 text-[#505050]">
          <div className="space-y-2 border-r border-[#505050] pr-3">
            {location && (
              <div className="flex items-start gap-2">
                <FontAwesomeIcon icon={faMap} className="mt-1" />
                <span>{location}</span>
              </div>
            )}
            <div className="flex items-start gap-2">
              <FontAwesomeIcon icon={faClock} className="mt-1" />
              <span>{tour.duration_days} ngày</span>
            </div>
          </div>
          <div className="flex items-center justify-center pl-3 text-center text-xl font-bold text-main xl:text-[18px]">
            {priceLabel}
          </div>
        </div>
        <Link to={link}>
          <Button className="w-full">
             Xem chi tiết

          </Button>
          
        </Link>
      </div>
    </article>
  );
}

function BestTour() {
  const { ref, view } = useAnimationScroll(0.2);
  const [tours, setTours] = useState<Tour[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    tourService
      .getAllTours(true)
      .then((data) => {
        if (active) {
          setTours(
            data
              .filter((tour) => tour.status === "active")
              .sort((a, b) => b.tour_id - a.tour_id)
              .slice(0, 6),
          );
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <section style={{ backgroundImage: `url(${Background})` }}>
      <LayoutContainer className="!px-4 lg:!px-[80px]">
        <div ref={ref} className={view ? "motion-safe:animate-zoomIn" : ""}>
          <div className="text-center">
            <div className="mb-[15px] text-[24px] font-bold text-main">
              Chuyến đi tuyệt vời
            </div>
            <h2 className="mt-[15px] text-[32px] font-bold uppercase text-black sm:text-[40px]">
              Gói kỳ nghỉ tốt nhất
            </h2>
            <p className="mx-auto mb-10 mt-[30px] max-w-3xl text-[#505050]">
              Khám phá gói kỳ nghỉ hoàn hảo, được thiết kế riêng cho mọi hành
              trình mơ ước của bạn. Từ các khu nghỉ dưỡng sang trọng đến những
              chuyến phiêu lưu kỳ thú, mọi chi tiết đều được chăm chút tỉ mỉ.
              Điều này cho phép bạn hoàn toàn đắm mình vào trải nghiệm và khám
              phá thế giới mà không cần lo lắng.
            </p>
          </div>
          {error ? (
            <p role="status" className="mb-6 text-center">
              Chưa thể tải danh sách tour.{" "}
              <button
                type="button"
                className="font-bold underline"
                onClick={() => {
                  setError(false);
                  setAttempt((value) => value + 1);
                }}
              >
                Thử lại
              </button>
            </p>
          ) : !tours ? (
            <p role="status" className="mb-6 text-center">
              Đang tải tour…
            </p>
          ) : tours.length === 0 ? (
            <p className="mb-6 text-center">Hiện chưa có tour đang mở.</p>
          ) : (
            <Swiper
              slidesPerView={1}
              spaceBetween={20}
              breakpoints={{
                640: { slidesPerView: 2 },
                1024: { slidesPerView: 3, spaceBetween: 30 },
              }}
              loop={tours.length > 3}
              rewind={tours.length <= 3}
              pagination={{ clickable: true }}
              modules={[Pagination, Autoplay]}
              autoplay={
                tours.length > 1
                  ? { delay: 5000, disableOnInteraction: false }
                  : false
              }
              className="mySwiper !pb-[50px] [&_.swiper-pagination-bullet-active]:bg-main [&_.swiper-wrapper]:items-stretch"
            >
              {tours.map((tour) => (
                <SwiperSlide key={tour.tour_id} className="!h-auto">
                  <TourCard tour={tour} />
                </SwiperSlide>
              ))}
            </Swiper>
          )}
          <div className="mt-[5px] flex justify-center">
            <Link
              to="/destination"
              className="rounded-lg bg-main px-[35px] py-2.5 font-bold uppercase text-white transition hover:bg-secondary hover:text-black"
            >
              Xem thêm
            </Link>
          </div>
        </div>
      </LayoutContainer>
    </section>
  );
}

export default memo(BestTour);
