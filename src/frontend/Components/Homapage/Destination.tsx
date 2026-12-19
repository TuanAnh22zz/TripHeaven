import { memo, type FC, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import LayoutContainer from '../../Components/All/LayoutContainer';

import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import { Pagination, Navigation, Autoplay } from 'swiper/modules';
import destinationService from '../../services/destination.service';
import type { DestinationType } from '../../types/detination.types';
//@ts-ignore
import Destination_1 from '../../assets/images/destinations-1-3.jpg';
//@ts-ignore
import DestinationBackground from '../../assets/images/Bg.png';

export interface InfoDestinationProps {
  id: number;
  name: string;
  slug: string;
  image: string;
}

interface RenderDestinationProps {
  destination: InfoDestinationProps;
}

const ItemDestination: FC<RenderDestinationProps> = ({ destination }) => (
  <Link to={`/destinations/${destination.slug}/tours`} className="block">
    <div className="">
      <div
        className="max-w-full w-[386] h-[405px] rounded-[20px]"
        style={{ backgroundImage: `url(${destination.image})` }}
      />
      <div className="font-[700] text-[20px] pt-[20px]">{destination.name}</div>
    </div>
  </Link>
);

function Destination() {
  const [destinations, setDestinations] = useState<InfoDestinationProps[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isActive = true;

    destinationService.getAllDestinations()
      .then((items: DestinationType[]) => {
        if (!isActive) return;
        setDestinations(items.map((item) => ({
          id: item.destination_id,
          name: item.name,
          slug: item.slug,
          image: item.thumbnail_url || Destination_1,
        })));
      })
      .catch((requestError) => {
        console.error('Không tải được danh sách địa điểm:', requestError);
        if (isActive) setError('Không tải được danh sách địa điểm.');
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const destinationSlides = Array.from(
    { length: Math.ceil(destinations.length / 3) },
    (_, index) => destinations.slice(index * 3, index * 3 + 3),
  );

  return (
    <div className="" style={{ backgroundImage: `url(${DestinationBackground})` }}>
      <LayoutContainer className="!px-[0]">
        <div className="text-center">
          <div className="text-main font-[700] text-[24px] mb-[15px]">Go &amp; Discover</div>
          <div className="text-black mt-[15px] text-[40px] uppercase font-[700]">Thành phố tuyệt vời</div>
          <div className="mt-[30px] mb-[40px] text-[#505050] px-[200px]">
            Khám phá những thành phố tuyệt vời trên thế giới, nơi sự kết hợp hoàn hảo giữa kiến trúc, văn hóa đa dạng và cuộc sống sôi động tạo nên những trải nghiệm đáng nhớ.
          </div>
        </div>
        <div className="relative [&_.swiper-button-prev]:text-main [&_.swiper-button-next]:text-main [&_.swiper-pagination-bullet-active]:bg-main">
          {isLoading ? (
            <p className="py-12 text-center">Đang tải địa điểm...</p>
          ) : error ? (
            <p role="alert" className="py-12 text-center text-red-600">{error}</p>
          ) : destinations.length === 0 ? (
            <p className="py-12 text-center">Chưa có địa điểm nào.</p>
          ) : (
            <Swiper
              slidesPerView={1}
              spaceBetween={30}
              loop={destinationSlides.length > 1}
              pagination={{ clickable: true }}
              navigation={true}
              modules={[Pagination, Navigation, Autoplay]}
              autoplay={{
                delay: 5000,
                disableOnInteraction: false,
              }}
              className="mySwiper"
            >
              {destinationSlides.map((slide, index) => (
                <SwiperSlide key={index} className="px-[80px] py-[50px]">
                  <div className="grid grid-cols-3 gap-x-[30px]">
                    {slide.map((item) => (
                      <ItemDestination key={item.id} destination={item} />
                    ))}
                  </div>
                </SwiperSlide>
              ))}
            </Swiper>
          )}
        </div>
      </LayoutContainer>
    </div>
  );
}

export default memo(Destination);
