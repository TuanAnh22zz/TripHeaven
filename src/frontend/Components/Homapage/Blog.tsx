import { memo, type FC, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import LayoutContainer from '../../Components/All/LayoutContainer';
import Button from '../../Components/All/Button';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import { Pagination, Navigation } from 'swiper/modules';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDays, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import useAnimationScroll from '../../hook/Animation/useAnimationScroll';
import blogService from '../../services/blog.service';
import type { BlogPost } from '../../types/blog.types';
//@ts-ignore
import ImageBlog1 from '../../assets/images/6-2-342x252.jpg';

interface RenderInfoBlogProps {
  blog: BlogPost;
}

const ItemBlog: FC<RenderInfoBlogProps> = ({ blog }) => {
  const publishedDate = blog.published_at
    ? new Date(blog.published_at).toLocaleDateString('vi-VN')
    : 'Chưa cập nhật';

  return (
    <div className="border-main p-[20px] border-solid border-[3px] rounded-[20px] h-full flex flex-col">
      <img
        src={blog.thumbnail_url || ImageBlog1}
        alt={blog.title}
        className="w-[341px] h-[251px] max-w-full rounded-[20px] mb-[30px]"
      />
      <Link to={`/blogs/${blog.post_id}`} className="text-[24px] font-[700]">
        {blog.title}
      </Link>
      <p className="text-[16px] font-[400] text-[#505050] pt-[10px] pb-[40px] flex-1">
        {blog.excerpt || 'Chưa có phần giới thiệu cho bài viết này.'}
      </p>
      <div className="flex items-center justify-start">
        <FontAwesomeIcon icon={faCalendarDays} style={{ color: '#4CAF50' }} size="lg" className="pr-[5px]" />
        <time dateTime={blog.published_at ?? undefined}>{publishedDate}</time>
      </div>

      <button className="text-white bg-main px-[35px] py-2.5 mt-[20px] relative overflow-hidden font-[700] text-[16px] rounded-lg
        after:content-['']
        after:absolute
        after:top-0
        after:bottom-0
        after:left-0 after:w-0
        after:bg-secondary
        after:hover:w-full
        after:transition-[width]
        after: ease-linear
        duration-1000">
        <Link to={`/blogs/${blog.post_id}`} className="relative z-10 flex items-center">
          <span>Đọc thêm</span>
          <FontAwesomeIcon icon={faArrowRight} className="ml-[10px]" />
        </Link>
      </button>
    </div>
  );
};

function Blog() {
  const { ref: ref1, view: view1 } = useAnimationScroll(0.5);
  const { ref: ref2, view: view2 } = useAnimationScroll(0.5);
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isActive = true;

    blogService.getPublishedBlogs()
      .then((publishedBlogs) => {
        if (isActive) setBlogs(publishedBlogs.slice(0, 6));
      })
      .catch((requestError) => {
        console.error('Không tải được danh sách bài viết:', requestError);
        if (isActive) setError('Không tải được danh sách bài viết.');
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const blogSlides = Array.from(
    { length: Math.ceil(blogs.length / 3) },
    (_, index) => blogs.slice(index * 3, index * 3 + 3),
  );

  return (
    <div className="">
      <LayoutContainer className="!px-[0]">
        <div ref={ref1} className={`text-center ${view1 ? 'animate-zoomIn' : 'opacity-0'}`}>
          <div className="text-main font-[700] text-[24px] mb-[15px]">Blog &amp; Tin tức</div>
          <div className="text-black mt-[15px] text-[40px] uppercase font-[700]">Tin tức mới nhất</div>
          <p className="mt-[30px] mb-[40px] text-[#505050] px-[300px]">
            Khám phá bài viết mới nhất với thông tin nổi bật, các xu hướng mới nhất và nội dung hữu ích để giúp bạn cập nhật và được thông tin tức thời..
          </p>
        </div>
        <div
          ref={ref2}
          className={`
            relative
            [&_.swiper-button-prev]:text-main
            [&_.swiper-button-next]:text-main
            [&_.swiper-pagination-bullet-active]:bg-main
            ${view2 ? 'animate-zoomIn' : 'opacity-0'}
          `}
        >
          {isLoading ? (
            <p className="py-12 text-center">Đang tải bài viết...</p>
          ) : error ? (
            <p role="alert" className="py-12 text-center text-red-600">{error}</p>
          ) : blogs.length === 0 ? (
            <p className="py-12 text-center">Chưa có bài viết nào được xuất bản.</p>
          ) : (
            <Swiper
              slidesPerView={1}
              spaceBetween={30}
              loop={blogSlides.length > 1}
              navigation={true}
              modules={[Pagination, Navigation]}
              className="mySwiper"
            >
              {blogSlides.map((slide, index) => (
                <SwiperSlide key={index} className="px-[80px] py-[50px]">
                  <div className="grid grid-cols-3 gap-x-[30px]">
                    {slide.map((blog) => (
                      <ItemBlog key={blog.post_id} blog={blog} />
                    ))}
                  </div>
                </SwiperSlide>
              ))}
            </Swiper>
          )}
        </div>
        <div className="flex items-center justify-center ">
          
          <Link to="/blog">
            <Button>Xem thêm</Button>
          </Link>
        </div>
      </LayoutContainer>
    </div>
  );
}

export default memo(Blog);
