import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faHotel, faCalendarDays, faMap, faCloudSunRain, faHeart,
  faUtensils, faLanguage, faClock, faWifi, faChild, faPerson,
  faCircleCheck, faCircleXmark, faLocationDot
} from '@fortawesome/free-solid-svg-icons';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import { Pagination, Navigation } from 'swiper/modules';
import tourService from '../../services/tour.service';
import { Tour } from '../../types/tour.types';
// @ts-ignore
import LayoutContainer from '../All/LayoutContainer';
import { TourImage } from 'src/frontend/types/tour-image.types';
import { Itinerary } from 'src/frontend/types/itinerary.types';
import { PriceOption } from 'src/frontend/types/price-option.types'; 
import { getDiscountedPrice, normalizeDiscountPercent } from '../../utils/price';
import PopupBooking from '../Popup/PopupBooking'; 
const PopupBookingComponent = PopupBooking as React.FC<any>; 


interface TourWithPriceOptions extends Tour {
  price_options?: PriceOption[];
}




const icons = {
  hotel: <FontAwesomeIcon icon={faHotel} style={{ color: '#4CAF50' }} />,
  calendar: <FontAwesomeIcon icon={faCalendarDays} style={{ color: '#4CAF50' }} />,
  map: <FontAwesomeIcon icon={faMap} style={{ color: '#4CAF50' }} />,
  season: <FontAwesomeIcon icon={faCloudSunRain} style={{ color: '#4CAF50' }} />,
  heart: <FontAwesomeIcon icon={faHeart} style={{ color: '#4CAF50' }} />,
  meal: <FontAwesomeIcon icon={faUtensils} style={{ color: '#4CAF50' }} />,
  clock: <FontAwesomeIcon icon={faClock} style={{ color: '#4CAF50' }} />,
};

const TourDetail: React.FC =  () => {
  const { id } = useParams<{ id: string }>();
  const [tour, setTour] = useState<TourWithPriceOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [showBookingPopup, setShowBookingPopup] = useState(false);

  useEffect(() => {
    const fetchTour = async () => {
      if (!id) return;
      try {
        {
        setLoading(true);
        const data = await tourService.getTourById(id); 
        setTour(data);
      } }catch (err) {
        console.error('Lỗi tải tour:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTour();
  }, [id]);

  if (loading) {
    return (
      <LayoutContainer>
        <div className="text-center py-32 text-2xl font-bold">Đang tải tour...</div>
      </LayoutContainer>
    );
  }

  if (!tour) {
    return (
      <LayoutContainer>
        <div className="text-center py-32 text-2xl text-red-600">Không tìm thấy tour!</div>
      </LayoutContainer>
    );
  }

  const priceOptions = tour.price_options || [];
  
  let adultPrice = priceOptions.find(opt => opt.option_name.toLowerCase().includes('người lớn') || opt.option_name.toLowerCase().includes('adult'));
  
 
  if (!adultPrice && tour.price) {
      adultPrice = { price_option_id: 0, option_name: 'Người lớn', price: tour.price, tour_id: tour.tour_id };
  } else if (!adultPrice && priceOptions.length > 0) {
     
      adultPrice = priceOptions[0];
  }

  
  const childPrice = priceOptions.find(opt => opt.option_name.toLowerCase().includes('trẻ em') || opt.option_name.toLowerCase().includes('child'));

  
  const otherPrices = priceOptions.filter(opt => opt !== adultPrice && opt !== childPrice && (adultPrice === priceOptions[0] ? opt !== priceOptions[0] : true));

  const priceDisplayList: PriceOption[] = [];
  if (adultPrice && Number(adultPrice.price) > 0) priceDisplayList.push(adultPrice);
  if (childPrice && Number(childPrice.price) > 0 && childPrice !== adultPrice) priceDisplayList.push(childPrice);
  priceDisplayList.push(...otherPrices);


  const sidebarItems = [
    { title: 'Chỗ ở', text: tour.accommodation || 'Không có thông tin', icon: icons.hotel },
    { title: 'Thời gian', text: `${tour.duration_days} Ngày`, icon: icons.calendar },
    { title: 'Lịch trình', text: tour.journey || 'Xem chi tiết bên dưới', icon: icons.map },
    { title: 'Mùa tốt nhất', text: tour.best_season || 'Cả năm', icon: icons.season },
    { title: 'Trạng thái', text: tour.status === 'active' ? 'Còn chỗ' : 'Hết chỗ', icon: icons.heart },
    { title: 'Bữa ăn', text: tour.meal || 'Theo lịch trình', icon: icons.meal },
  ];

  return (
    <div>
      <div className="relative h-96 md:h-screen max-h-screen overflow-hidden rounded-3xl mb-12 shadow-2xl mt-12">
        <img
          src={tour.main_image_url || 'https://via.placeholder.com/1200x800'}
          alt={tour.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"></div>
        <div className="absolute bottom-0 left-0 right-0 p-8 md:p-16 text-white">
          <h1 className="text-5xl md:text-4xl font-bold mb-6 drop-shadow-2xl uppercase">
            {tour.name}
          </h1>
        
          <div className="flex flex-wrap gap-8 text-2xl md:text-3xl">
            <div className="flex items-center gap-4 text-xl">
              <FontAwesomeIcon icon={faClock} />
              <span>{tour.duration_days} ngày</span>
            </div>
            <div className="flex items-center gap-4 text-xl">
              <FontAwesomeIcon icon={faMap} />
              {tour.destinations?.length ? (
                <ul className="flex flex-wrap gap-x-3 gap-y-2">
                  {tour.destinations.map(destination => (
                    <li key={destination.slug}>
                      <Link
                        className="underline"
                        title={`Xem các tour tại ${destination.name}`}
                        to={`/destinations/${encodeURIComponent(destination.slug)}/tours`}
                      >
                        {destination.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <span>Việt Nam</span>}
            </div>
          </div>
        </div>
      </div>

      <LayoutContainer className="!px-[10px]">
        <div className="flex flex-wrap">
         
          <div className="w-3/5 space-y-[80px]">
             
            <div className="flex flex-wrap">
              <div className="w-3/4">
                <h1 className="text-[32px] font-bold">{tour.name}</h1>
              </div>
              <div className="w-1/4 flex justify-end">
                <div className="grid grid-rows-2 text-center drop-shadow-lg">
                  <div className="bg-main px-[30px] rounded-t-md">
                    <span className="text-[32px] text-white">{tour.duration_days}</span>
                  </div>
                  <div className="bg-white flex justify-center items-center rounded-b-md">
                    <span>Ngày</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="w-full">
              <Swiper
                slidesPerView={1}
                loop={true}
                navigation={true}
                pagination={{ clickable: true }}
                modules={[Pagination, Navigation]}
                className="[&_.swiper-button-prev]:text-white [&_.swiper-button-next]:text-white [&_.swiper-pagination-bullet-active]:bg-white"
              >
                {tour.main_image_url && (
                  <SwiperSlide>
                    <img src={tour.main_image_url} alt={tour.name} className="w-full h-[561px] object-cover rounded-[8px]" />
                  </SwiperSlide>
                )}
                {tour.images?.map((img: TourImage) => (
                  <SwiperSlide key={img.image_id}>
                    <img src={img.image_url} alt={img.alt_text || tour.name} className="w-full h-[561px] object-cover rounded-[8px]" />
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>

            <div className="px-[15px] space-y-10">
              <div className="space-y-8 px-[40px]">
                <h2 className="text-[28px]">Tổng quan</h2>
                <div
                  className="text-[#505050] whitespace-pre-line text-lg leading-8"
                  dangerouslySetInnerHTML={{ __html: tour.description || 'Chưa có mô tả' }}
                />
              </div>

              {tour.itineraries && tour.itineraries.length > 0 && (
                <div className="px-[40px]">
                  <h2 className="text-[28px] mb-[40px]">Hành trình chi tiết</h2>
                  <ol>
                    {tour.itineraries.map((day: Itinerary, idx: number) => (
                      <li key={day.itinerary_id} className="relative pb-10 ms-4">
                        <div className="absolute w-0.5 h-full bg-gray-300 top-8 left-0"></div>
                        <div className="absolute w-[30px] h-[30px] bg-main rounded-full -start-3.5 border border-white flex items-center justify-center">
                          {idx === tour.itineraries!.length - 1 ? (
                            <FontAwesomeIcon icon={faMap} style={{ color: 'white', fontSize: '13px' }} />
                          ) : (
                            <FontAwesomeIcon icon={faLocationDot} style={{ color: 'white', fontSize: '13px' }} />
                          )}
                        </div>
                        <div className="pl-[35px] space-y-3">
                          <div className="flex flex-wrap text-[18px] font-semibold">
                            <span>Ngày {day.day_number}:</span>
                            <span className="ml-2 text-gray-600">{day.title}</span>
                          </div>
                          <p
                            className="text-base text-gray-500"
                            dangerouslySetInnerHTML={{ __html: day.description || '' }}
                          />
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* CHI PHÍ */}
              <div className="space-y-8 px-[40px]">
                            <div>
                                <h2 className="text-[28px]">Chi phí</h2>
                            </div>
                           
                           <div>
                                <h2 className="text-[20px]">Chi phí bao gồm</h2>
                                <ul className="space-y-4 text-[#505050] mt-[40px]">
                                    <li>
                                    <div className="flex flex-wrap">
                                            <div className="w-fit">
                                                <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                            </div>
                                            <div className="w-3/4">
                                                <span>
                                                    Pick-up or Drop-off service from and to Airport(in our own vehicle)
                                                </span>
                                            </div>
                                        </div>
                                    
                                    </li>
                                    <li>
                                    <div className="flex flex-wrap">
                                            <div className="w-fit">
                                                <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                            </div>
                                            <div className="w-3/4">
                                                <span>
                                                    Transportation to and from!!                                                    
                                                </span>
                                            </div>
                                        </div>                                           
                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                            <div className="w-fit">
                                                <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                            </div>
                                            <div className="w-3/4">
                                                <span>
                                                    Food all along the trip(Breakfast, Lunch, Dinner and a cup of coffee or tea) and accommodations during the trip in hotels with family environment.
                                                </span>
                                            </div>
                                        </div>
                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                            <div className="w-fit">
                                                <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                            </div>
                                            <div className="w-3/4">
                                                <span>
                                                    Transportation, food, accommodation and insurance of Guide during the trip
                                                </span>
                                            </div>
                                        </div>
                                    
                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                                <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        Down jacket, all-season sleeping bag, duffel bag and trekking map(in case if you don’t have your own. Down jacket, sleeping bag and duffel bag must be returned after completion of the trip)
                                                    </span>
                                                </div>
                                        </div>
                                    </li>
                                    <li>
                                    <div className="flex flex-wrap">
                                        <div className="w-fit">
                                            <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                        </div>
                                        <div className="w-3/4">
                                            <span>
                                                First Aid Medical Kit(Your guide will carry the Medical Kit but we also advise to bring yourself for your own use, as far as possible)
                                            </span>
                                        </div>
                                    </div>
                                    
                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                            <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleCheck} style={{color: '#4CAF50'}} className='pr-[10px]'/>                                                
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        All the required permits and paperwork
                                                    </span>
                                            </div>
                                        </div>
                                        
                                    </li>
                                </ul>
                           </div>

                           <div>
                                <h2 className="text-[20px]">Chi phí không bao gồm</h2>
                                <ul className="space-y-4 text-[#505050]  mt-[40px]">
                                    <li>
                                        <div className="flex flex-wrap">
                                                <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        International Airfare
                                                    </span>
                                                </div>
                                        </div> 
                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                            <div className="w-fit">
                                                <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                            </div>
                                            <div className="w-3/4">
                                                <span>
                                                    Visa Charges
                                                </span>
                                            </div>
                                        </div>
                                        
                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                                <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        Hotel Expenses(In Kathmandu, some packages do include hotel expenses)
                                                    </span>
                                                </div>
                                        </div>
                                        
                                    

                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                                    <div className="w-fit">
                                                        <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                    </div>
                                                    <div className="w-3/4">
                                                        <span>
                                                            Your travel and medical insurance
                                                        </span>
                                                    </div>
                                        </div>
                                        
                                    </li>
                                    <li>
                                    <div className="flex flex-wrap">
                                                <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        Personal Expenses such as shopping, bar bills, hot shower, telephone, laundry, titbits etc
                                                    </span>
                                                </div>
                                        </div>
                                    

                                    </li>
                                    <li>
                                    <div className="flex flex-wrap">
                                                <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        Food and accommodations in Kathmandu
                                                    </span>
                                                </div>
                                        </div>

                                    </li>
                                    <li>
                                    <div className="flex flex-wrap">
                                                <div className="w-fit">
                                                    <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                </div>
                                                <div className="w-3/4">
                                                    <span>
                                                        Services not mentioned or not promised by the agent/agency expenses.
                                                    </span>
                                                </div>
                                        </div>
                                    

                                    </li>
                                    <li>
                                        <div className="flex flex-wrap">
                                                    <div className="w-fit">
                                                        <FontAwesomeIcon icon={faCircleXmark} style={{color: 'red'}} className='pr-[10px]' />                                             
                                                    </div>
                                                    <div className="w-3/4">
                                                        <span>
                                                            Emergency expenses such as expenses on chartered helicopter.
                                                        </span>
                                                    </div>
                                        </div>
                                    

                                    </li>
                                
                                </ul>
                           </div>
                        </div>
                        {/* Phần bản đồ */}
                        <div className="space-y-4 px-[40px]">
                            <h2 className="text-[28px]">Bản đồ tham quan</h2>
                            <div>
                                <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3919.954410425894!2d106.67525717504132!3d10.73799718940843!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x31752f62a90e5dbd%3A0x674d5126513db295!2zVHLGsOG7nW5nIMSQ4bqhaSBo4buNYyBDw7RuZyBuZ2jhu4cgU8OgaSBHw7Ju!5e0!3m2!1svi!2s!4v1756102408935!5m2!1svi!2s" width="600" height="450" style={{border: "0"}} allowFullScreen={true} loading="lazy" referrerPolicy="no-referrer-when-downgrade"></iframe>
                            </div>
                        </div>
                        {/* Phần form */}
                        <div className="space-y-5 w-full px-[40px]">
                            <div className="flex flex-wrap">
                                <h2>
                                    Bạn có thể gửi yêu cầu của mình qua mẫu dưới đây
                                </h2>
                            </div>
                            
                            <div className="flex flex-wrap">
                                <div className="w-full">
                                    <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Tên của bạn: <span className="text-red-500">*</span></label>
                                    <input type="text" id="default-input" placeholder="Nhập tên *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                </div> 
                            </div>

                            <div className="flex flex-wrap">
                                <div className="w-full">
                                    <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Email: <span className="text-red-500">*</span></label>
                                    <input type="text" id="default-input" placeholder="Nhập Email *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                </div>
                            </div>

                            <div className="flex flex-wrap">
                                <div className="w-full">
                                    <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Chủ đề đã yêu cầu: <span className="text-red-500">*</span></label>
                                    <input type="text" id="default-input" placeholder="Nhập chủ đề đã yêu cầu: *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                </div>
                            </div>

                            <div className="flex flex-wrap">
                                <div className="w-1/2">
                                    <div className="pr-[30px]" >
                                        <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Chọn quốc gia<span className="text-red-500">*</span></label>
                                        <select id="default"  className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]">
                                            <option value="Country">Chọn quốc gia: *</option>
                                            <option value="US">United States</option>
                                            <option value="CA">Canada</option>
                                            <option value="FR">France</option>
                                            <option value="DE">Germany</option>
                                        </select>
                                         
                                    </div>
                                  
                                </div>
                                <div className="w-1/2 pl-[30px] flex justify-end items-center">
                                    <div className="w-full">
                                        <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Số liên lạc: <span className="text-red-500">*</span></label>
                                        <input type="text" id="default-input" placeholder="Số liên lạc: *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                    </div>
                                 
                                </div>
                            </div>

                            <div className="flex flex-wrap">
                                <div className="w-1/2">
                                    <div className="pr-[30px]" >
                                        <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Số người lớn: <span className="text-red-500">*</span></label>
                                        <input type="text" id="default-input" placeholder="Số người lớn: *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                    </div>
                                  
                                </div>
                                <div className="w-1/2 pl-[30px] flex justify-end items-center">
                                    <div className="w-full">
                                        <label htmlFor="default-input" className="block mb-2 text-sm font-medium ">Số trẻ em: <span className="text-red-500">*</span></label>
                                        <input type="text" id="default-input" placeholder="Số trẻ em: *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                    </div>
                                 
                                </div>
                            </div>

                            <div className="flex flex-wrap">
                                <div className="w-full">
                                    <label  htmlFor="default-input" className="block mb-2 text-sm font-medium ">Nhập nội dung: <span className="text-red-500">*</span></label>
                                    <textarea name="" id="" cols={30} rows={10} placeholder="Nhập nội dung: *" className="bg-gray-50 border border-[#505050] text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"></textarea>
                                </div>
                            </div>

                          

                            <div className="flex flex-wrap pt-[20px]">
                                <div className="w-full">
                                    <button className="bg-main w-full py-[15px] text-white font-[700] rounded-md">
                                        Gửi Email
                                    </button>
                                </div>
                             
                            </div>
                          
                        </div>
                       


                  
                    
            </div>
          </div>

          {/* SIDEBAR BÊN PHẢI – ĐÃ CHỈNH SỬA PHẦN GIÁ */}
          <div className="w-2/5">
            <div className="flex justify-end drop-shadow-2xl mb-10">
              <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                <div className="bg-white rounded-[10px] px-[20px] space-y-6">
                  {/* PHẦN GIÁ ĐÃ CHỈNH SỬA ĐỂ HIỂN THỊ NHIỀU TUỲ CHỌN */}
                  <div className="pt-[40px] space-y-4">
                    
                    {/* Lặp qua danh sách giá đã sắp xếp */}
                    {priceDisplayList.map((option, index) => {
                      const discount = normalizeDiscountPercent(tour.discount_percent);
                      const discountedPrice = getDiscountedPrice(option.price, discount);
                      return (
                        <div key={option.price_option_id || index} className={`${index > 0 ? 'pt-4 border-t' : ''}`}>
                            <div className="mb-1 flex flex-col items-start gap-1 text-[14px] font-semibold text-[#505050]">
                                <span>Giá {option.option_name}</span>
                                {discount > 0 && <span className="inline-flex whitespace-nowrap rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-600">Tiết kiệm {discount}%</span>}
                            </div>
                            <div>
                                {discount > 0 && <span className="mr-2 text-sm text-gray-400 line-through">{Number(option.price).toLocaleString('vi-VN')}đ</span>}
                                <span className="text-[28px] font-bold text-orange-600">
                                    {(discount > 0 ? discountedPrice : Number(option.price)).toLocaleString('vi-VN')}đ
                                </span>
                                <span className="text-[14px] text-[#505050]"> / {option.option_name}</span>
                            </div>
                        </div>
                      );
                    })}

                  </div>

                  <button onClick={() => setShowBookingPopup(true)} className="bg-main text-white py-[20px] w-full font-bold text-[18px] rounded-md hover:opacity-90 transition">
                    Đặt lịch ngay
                  </button>
                  <div className="text-center text-[14px]">
                    <span>Cần hỗ trợ? </span>
                    <a href="/contact" className="text-main font-medium">Gửi tin nhắn</a>
                  </div>
                </div>
              </div>
            </div>

            <div className="pl-[125px] py-[50px]">
              <ul className="space-y-8">
                {sidebarItems.map((item, idx) => (
                  <li key={idx} className="space-y-2">
                    <div className="flex items-center gap-3">
                      {item.icon}
                      <label className="text-[13px] text-[#06162666]">{item.title}</label>
                    </div>
                    <span className="text-[15px] text-[#505050] block ml-8">{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        {showBookingPopup && tour && (
        <PopupBookingComponent tour={tour as TourWithPriceOptions} onClose={() => setShowBookingPopup(false)} />
)}
      </LayoutContainer>
    </div>
  );
};

export default TourDetail;
