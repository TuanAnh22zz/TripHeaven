
import { memo, FC, useEffect, useState } from "react";
import blogService from "../../services/blog.service";
import { BlogPost } from "../../types/blog.types";

import LayoutContainer from "../All/LayoutContainer";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarDays, faEye, faArrowRight } from "@fortawesome/free-solid-svg-icons";
import Button from "../All/Button";
//@ts-ignore
import ImageBlog1 from '../../assets/images/Blog/6-2.jpg';
import useAnimationScroll from "../../hook/Animation/useAnimationScroll";

const POSTS_PER_PAGE = 3;

interface RenderPostBlog {
    blog: BlogPost;
}

const RenderInfoBlog: FC<RenderPostBlog> = ({ blog }) => {
    const publishedDate = blog.published_at
        ? new Date(blog.published_at).toLocaleDateString("vi-VN")
        : "Chưa cập nhật";

    return (
        <article className="flex flex-wrap rounded-[20px] solid border-main border-[1px]">
            <div className="w-full">
                <img
                    src={blog.thumbnail_url || ImageBlog1}
                    alt={blog.title}
                    className="w-full rounded-t-[20px]"
                />
            </div>
            <div className="px-[50px] py-[40px]">
                <div className="mb-4 flex flex-wrap gap-2">
                {blog.categories?.map((category) => (
                    <span
                    key={`category-${category.categories_id}`}
                    className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-800"
                    >
                    {category.name}
                    </span>
                ))}

                {blog.tags?.map((tag) => (
                    <span
                    key={`tag-${tag.tag_id}`}
                    className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700"
                    >
                    #{tag.name}
                    </span>
                ))}
                </div>
                <h2 className="text-[30px] font-[700] hover:text-main3 uppercase">{blog.title}</h2>
                <p className="text-[16px] text-gray-500 mt-[10px]">
                    {blog.excerpt || "Chưa có phần giới thiệu cho bài viết này."}
                </p>
                <hr className="border-main solid border-[1px] w-full mt-[50px] mb-[20px]" />
                <ul className="flex flex-wrap gap-x-6 gap-y-2">
                    <li>
                        <FontAwesomeIcon icon={faCalendarDays} style={{ color: '#4CAF50' }} size="lg" className="pr-[8px]" />
                        {publishedDate}
                    </li>
                    <li>
                        <FontAwesomeIcon icon={faEye} style={{ color: '#4CAF50' }} size="lg" className="pr-[8px]" />
                        Lượt xem ({blog.view_count})
                    </li>
                </ul>
                <div className="mt-[20px]">
                    <Button>
                        Đọc thêm
                        <FontAwesomeIcon icon={faArrowRight} className="pl-[10px]" size="sm" />
                    </Button>
                </div>
            </div>
        </article>
    );
};


function Post () {
    const { ref: ref1 } = useAnimationScroll(0.1);
    const [blogs, setBlogs] = useState<BlogPost[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
    const [selectedTagId, setSelectedTagId] = useState<number | null>(null);

    const categories = blogs
        .flatMap((blog) => blog.categories ?? [])
        .filter((category, index, list) =>
            list.findIndex((item) => item.categories_id === category.categories_id) === index,
        );
    const tags = blogs
        .flatMap((blog) => blog.tags ?? [])
        .filter((tag, index, list) =>
            list.findIndex((item) => item.tag_id === tag.tag_id) === index,
        );

    const filteredBlogs = blogs.filter(
        (blog) =>
            (selectedCategoryId === null ||
                blog.categories?.some((category) => category.categories_id === selectedCategoryId)) &&
            (selectedTagId === null ||
                blog.tags?.some((tag) => tag.tag_id === selectedTagId)),
    );
    const totalPages = Math.ceil(filteredBlogs.length / POSTS_PER_PAGE);
    const startIndex = (currentPage - 1) * POSTS_PER_PAGE;
    const currentBlogs = filteredBlogs.slice(startIndex, startIndex + POSTS_PER_PAGE);

    useEffect(() => {
        let isActive = true;

        blogService.getPublishedBlogs()
            .then((publishedBlogs) => {
                if (isActive) setBlogs(publishedBlogs);
            })
            .catch((requestError) => {
                console.error("Không tải được danh sách bài viết:", requestError);
                if (isActive) setError("Không tải được danh sách bài viết.");
            })
            .finally(() => {
                if (isActive) setIsLoading(false);
            });

        return () => {
            isActive = false;
        };
    }, []);
    return(
         <div>
        <LayoutContainer>
            <div className="flex flex-wrap  animate-slideTop">
                <div ref={ref1} className={`w-3/5 space-y-[60px]`}>
                    {isLoading ? (
                        <p>Đang tải bài viết...</p>
                    ) : error ? (
                        <p role="alert" className="text-red-600">{error}</p>
                    ) : filteredBlogs.length > 0 ? (
                        <>
                            {currentBlogs.map((blog) => (
                                <RenderInfoBlog key={blog.post_id} blog={blog} />
                            ))}

                            {totalPages > 1 && (
                                <nav
                                    aria-label="Phân trang bài viết"
                                    className="flex flex-wrap items-center justify-center gap-2"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => page - 1)}
                                        disabled={currentPage === 1}
                                        className="rounded-lg border border-main px-4 py-2 text-main transition hover:bg-main hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-main"
                                    >
                                        Trước
                                    </button>

                                    {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                                        <button
                                            key={page}
                                            type="button"
                                            onClick={() => setCurrentPage(page)}
                                            aria-current={currentPage === page ? "page" : undefined}
                                            className={`rounded-lg border border-main px-4 py-2 transition ${
                                                currentPage === page
                                                    ? "bg-main text-white"
                                                    : "text-main hover:bg-main hover:text-white"
                                            }`}
                                        >
                                            {page}
                                        </button>
                                    ))}

                                    <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => page + 1)}
                                        disabled={currentPage === totalPages}
                                        className="rounded-lg border border-main px-4 py-2 text-main transition hover:bg-main hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-main"
                                    >
                                        Tiếp
                                    </button>
                                </nav>
                            )}
                        </>
                    ) : (
                        <p>
                            {blogs.length > 0
                                ? "Không tìm thấy bài viết phù hợp với bộ lọc."
                                : "Chưa có bài viết nào được xuất bản."}
                        </p>
                    )}
                </div>
                <div className="w-2/5 px-[30px] space-y-[50px] ">
                    <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                            <div>
                                <label htmlFor="search-input" className="mb-2 text-[22px] font-medium capitalize">Search</label>
                                <hr className="border-main solid border-[2px] w-[20%] mb-[30px]" />
                                <div className="relative w-full">
                                    <input type="search" id="search-input" className="block p-[20px] w-full z-20 text-sm text-gray-900 bg-white rounded-[10px]" required />
                                    <button type="submit" className="absolute top-0 end-0 p-[20px] text-sm font-medium h-full text-white bg-main rounded-e-[10px]">
                                        Search
                                    </button>
                                </div>
                            </div>

                    </div>

                    <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">

                            <div>
                                <h2 className="mb-2 text-[22px] font-medium capitalize">New Post</h2>
                                <hr className="border-main solid border-[2px] w-[20%] mb-[30px]"/>
                                <ul className="space-y-[20px] ">
                                    <li className="hover:text-main duration-200 transition ">
                                        <a href="http://">10 Sun Hats For Beach Days, Long Hikes, And Everything In Between</a>
                                    </li>
                                    <li className="hover:text-main duration-200 transition">
                                        <a href="http://">Cambodia In August: Island Hopping And Weather Tips</a>
                                    </li>
                                    <li className="hover:text-main duration-200 transition">
                                        <a href="http://">Kenya vs Tanzania Safari: The Better African Safari Experience</a>
                                    </li>
                                    <li className="hover:text-main duration-200 transition">
                                        <a href="http://">A wonderful serenity has taken possession of my entire soul, like these sweet mornings of spring</a>
                                    </li>
                                    <li className="hover:text-main duration-200 transition">
                                        <a href="http://">Dorem ipsum dolor sit amet, consectetur adipiscing on a elit Curabitur argcu erat accumsan.</a>
                                    </li>
                                </ul>
                            </div>
                    </div>

                    <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                            <div>
                                <h2 className="mb-2 text-[22px] font-medium capitalize">Feedback</h2>
                                <hr className="border-main solid border-[2px] w-[20%] mb-[30px]" />
                                <div className="relative w-full">
                                    <ul className="space-y-[20px]">
                                        <li>
                                                <a href="http://">wp-travolo trong Dorem ipsum dolor sit amet, consectetur adipiscing on a elit Curabitur argcu erat accumsan.</a>
                                        </li>
                                        <li>
                                                <a href="http://">wp-travolo trong Dorem ipsum dolor sit amet, consectetur adipiscing on a elit Curabitur argcu erat accumsan.</a>
                                        </li>
                                        <li>
                                                <a href="http://">wp-travolo trong Dorem ipsum dolor sit amet, consectetur adipiscing on a elit Curabitur argcu erat accumsan.</a>
                                        </li>
                                    </ul>
                                   
                                </div>
                            </div>
                    </div>

                    <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                            <div>
                                <h2 className="mb-2 text-[22px] font-medium capitalize">Categories</h2>
                                <hr className="border-main solid border-[2px] w-[20%] mb-[30px]" />
                                <div className="relative w-full">
                                    <ul className="font-[700] space-y-5">
                                        <li>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedCategoryId(null);
                                                    setCurrentPage(1);
                                                }}
                                                className={`w-full rounded-[10px] border-main border-[2px] p-[20px] text-left transition duration-300 ${selectedCategoryId === null ? "bg-main text-white" : "hover:bg-main"}`}
                                            >
                                                Tất cả danh mục
                                            </button>
                                        </li>
                                        {categories.map((category) => (
                                            <li key={category.categories_id}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedCategoryId(category.categories_id);
                                                        setCurrentPage(1);
                                                    }}
                                                    className={`w-full rounded-[10px] border-main border-[2px] p-[20px] text-left transition duration-300 ${selectedCategoryId === category.categories_id ? "bg-main text-white" : "hover:bg-main"}`}
                                                >
                                                    {category.name}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                
                                </div>
                            </div>
                    </div> 

                    <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                            <div>
                                <label htmlFor="newsletter-input" className="mb-2 text-[22px] font-medium capitalize">Newsletter</label>
                                <hr className="border-main solid border-[2px] w-[20%] mb-[30px]" />
                                <div className="relative w-full space-y-4">
                                    <input type="search" id="newsletter-input" className="block p-[20px] w-full z-20 text-sm text-gray-900 bg-white rounded-[10px]" placeholder="Enter your email" required />
                                    <button type="submit" className="relative overflow-hidden w-full bg-main py-[18px] rounded-[10px] text-white uppercase font-[700]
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
                                        <span className="z-10 relative"> Subscribe</span>
                                           
                                    </button>
                                </div>
                            </div>
                    </div>

                    <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                            <div>
                                <h2 className="mb-2 text-[22px] font-medium capitalize">tag</h2>
                                <hr className="border-main solid border-[2px] w-[20%] mb-[30px]"/>
                                <div className="w-full flex flex-wrap gap-y-3 gap-x-3 text-[14px]">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedTagId(null);
                                            setCurrentPage(1);
                                        }}
                                        className={`rounded-[8px] p-[10px] transition duration-300 ${selectedTagId === null ? "bg-main text-white" : "bg-white hover:bg-main"}`}
                                    >
                                        Tất cả tag
                                    </button>
                                    {tags.map((tag) => (
                                        <button
                                            key={tag.tag_id}
                                            type="button"
                                            onClick={() => {
                                                setSelectedTagId(tag.tag_id);
                                                setCurrentPage(1);
                                            }}
                                            className={`rounded-[8px] p-[10px] transition duration-300 ${selectedTagId === tag.tag_id ? "bg-main text-white" : "bg-white hover:bg-main"}`}
                                        >
                                            {tag.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                    </div>

                    
                </div>
            </div>

            
        </LayoutContainer>
         </div>
    );
}
export default memo(Post);
