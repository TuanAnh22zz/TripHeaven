import { memo } from "react";
import Banner from "../Components/All/Banner";
import Trips from "../Components/ListDestination.jsx/Trips";
import "swiper/css";
import "swiper/css/pagination";
import "swiper/css/navigation";
function ListDestinations() {
  return (
    <div className="all">
      <Banner
        text1="Chi tiết chuyến đi"
        text2="Chuyến đi"
        text3="Trang chủ"
        link1="/"
        link2="/destination"
      />
      <Trips />
    </div>
  );
}
export default memo(ListDestinations);
