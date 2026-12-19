
import { memo, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import HeaderTop from "../Components/All/HeaderTop";
import Header from "../Components/All/Header";
import Banner from "../Components/All/Banner";
import Footer from "../Components/All/Footer";
import LayoutContainer from "../Components/All/LayoutContainer";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {faCalendarDays, faPenNib,  faBook} from "@fortawesome/free-solid-svg-icons"
import {faFacebookF, faInstagram, faPinterest} from "@fortawesome/free-brands-svg-icons"
import ImageBlog1 from "../assets/images/Blog/6-2.jpg"
import blogService from "../services/blog.service";
import type { BlogPost } from "../types/blog.types";


function DetailBlog () {
    const { id } = useParams<{ id: string }>();
    const [blog, setBlog] = useState<BlogPost | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!id) return;

        let isActive = true;
        setIsLoading(true);
        blogService.getPublishedBlogById(id)
            .then((post) => {
                if (isActive) setBlog(post);
            })
            .catch((requestError: any) => {
                if (!isActive) return;
                const message = requestError.response?.data?.message;
                setError(Array.isArray(message) ? message.join(', ') : message || 'Không tải được bài viết.');
            })
            .finally(() => {
                if (isActive) setIsLoading(false);
            });

        return () => {
            isActive = false;
        };
    }, [id]);

    const publishedDate = blog?.published_at
        ? new Date(blog.published_at).toLocaleDateString('vi-VN')
        : 'Chưa cập nhật';

    return (
        <div>
       
            <Banner
                text1="Blog Details"
                text2="Blog"
                text3="Home"
            />

            <div>
                <LayoutContainer>
                    <div className="flex flex-wrap">
                        <div className="w-3/5 space-y-[30px] px-[30px] drop-shadow-xl">
                            <div>
                                <h2 className="text-[30px] font-[700]">
                                    {isLoading ? 'Đang tải bài viết...' : blog?.title || 'Không tìm thấy bài viết'}
                                </h2>
                            </div>

                            <div>
                                <ul className="flex gap-8">
                                        <li>
                                            <span>
                                                <FontAwesomeIcon icon={faCalendarDays} style={{color: '#4CAF50'}} size="lg" className='pr-[8px]'/>
                                                {publishedDate}
                                            </span>
                                        </li>
                                        <li>
                                            <span>
                                                    <FontAwesomeIcon icon={faPenNib} style={{color: '#4CAF50'}} size="lg" className='pr-[8px]'/>
                                                    Tuan Anh
                                            </span>
                                        </li>
                                </ul>
                            </div>
                               
                            <div className="space-y-[30px]">
                                {error ? (
                                    <p role="alert" className="text-red-600">{error}</p>
                                ) : blog ? (
                                    <>
                                        {blog.thumbnail_url && (
                                            <img src={blog.thumbnail_url} alt={blog.title} className="w-full rounded-[10px]" />
                                        )}
                                        {blog.excerpt && <p className="font-medium">{blog.excerpt}</p>}
                                        <div className="space-y-[20px] whitespace-pre-line">
                                            {(blog.content || 'Bài viết chưa có nội dung.')
                                                .split(/\n+/)
                                                .filter((paragraph) => paragraph.trim().length > 0)
                                                .map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                                        </div>
                                    </>
                                ) : !isLoading ? (
                                    <p>Không tìm thấy bài viết.</p>
                                ) : null}
                            </div>

                            <div className="space-y-[50px]">
                                <hr className="border-main solid border-[0.5px] w-[100%] mb-[30px]"/>
                                <div className="grid grid-cols-2">
                                    <div className="flex flex-wrap gap-x-[20px] gap-y-3">
                                        <span>Danh mục:</span>
                                        <ul className="flex flex-wrap gap-3 text-[14px]">
                                            {blog?.categories?.length ? blog.categories.map((category) => (
                                                <li key={category.categories_id}>
                                                    <span className="bg-gray-100 p-[10px] rounded-[8px]">{category.name}</span>
                                                </li>
                                            )) : <li>Chưa phân loại</li>}
                                        </ul>
                                        <span>Thẻ:</span>
                                        <ul className="flex flex-wrap gap-3 text-[14px]">
                                            {blog?.tags?.length ? blog.tags.map((tag) => (
                                                <li key={tag.tag_id}>
                                                    <span className="bg-gray-100 p-[10px] rounded-[8px]">{tag.name}</span>
                                                </li>
                                            )) : <li>Chưa có tag</li>}
                                        </ul>
                                    </div>
                                    <div className="flex gap-5 justify-end">
                                        <span> Chia sẻ: </span>
                                        <ul className="flex gap-5 text-[14px]">
                                            <li>
                                                <a href="http://" className="bg-gray-100 p-[15px] rounded-[50%] "><FontAwesomeIcon icon={faFacebookF} /></a>
                                            </li>
                                            <li>
                                                <a href="http://" className="bg-gray-100 p-[15px] rounded-[50%] "><FontAwesomeIcon icon={faInstagram} />   </a>
                                            </li>
                                            <li>
                                                <a href="http://" className="bg-gray-100 p-[15px] rounded-[50%] "><FontAwesomeIcon icon={faPinterest} />  </a>
                                            </li>
                                        </ul>
                                    </div>
                                </div>
                                <hr className="border-main solid border-[0.5px] w-[100%] mb-[30px]"/>
                                    <div>
                                        <div className="grid grid-cols-2">
                                            <div className="flex">
                                                <a href="http://" className="flex gap-8 items-center">
                                                    <img src={ImageBlog1} alt="" className="w-[80px] h-[80px] rounded-[10px]" />
                                                    <span>Bài viết trước</span>
                                                </a>
                                            </div>
                                            <div className="flex items-center">
                                                <a href="http://"><FontAwesomeIcon icon={faBook} size="2xl" style={{color: "#4CAF50"}} /></a>
                                            </div>
                                            
                                        </div>
                                    </div>
                                <hr className="border-main solid border-[0.5px] w-[100%] mb-[30px]"/>
                                
                            </div>

                            <div className="space-y-[30px]">
                                <h3 className="text-[30px] font-[700] mb-[15px]">
                                    Comment
                                </h3>
                                <span>Your email address will not be published. Required fields are marked *</span>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-[30px] ">
                                        <div>
                                            <input type="text" id="default-input" placeholder="Enter your email: *" className="bg-gray-50 border border-main text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                        </div>
                                        <div>
                                            <input type="text" id="default-input" placeholder="Enter your name: *" className="bg-gray-50 border border-main text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"/>
                                        </div>
                                    </div>
                                    <textarea name="" id="" cols={30} rows={10} placeholder="Write a comment *" className="bg-gray-50 border border-main text-gray-900 text-sm rounded-lg  w-full py-[15px] px-[10px]"></textarea>
                                </div>

                                <div>
                                  <button type="submit" className="text-white bg-main font-[700] text-[16px] rounded-lg  px-5 py-2.5 mt-[5px] uppercase">
                                        Post comments
                                  </button>
                                </div>
                            </div>

                            
                        </div>
                        <div className="w-2/5 px-[30px] space-y-[50px]">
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
                                        <ul className="space-y-[20px]">
                                            <li>
                                                <a href="http://">10 Sun Hats For Beach Days, Long Hikes, And Everything In Between</a>
                                            </li>
                                            <li>
                                                <a href="http://">Cambodia In August: Island Hopping And Weather Tips</a>
                                            </li>
                                            <li>
                                                <a href="http://">Kenya vs Tanzania Safari: The Better African Safari Experience</a>
                                            </li>
                                            <li>
                                                <a href="http://">A wonderful serenity has taken possession of my entire soul, like these sweet mornings of spring</a>
                                            </li>
                                            <li>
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
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">Adventure</a>
                                                </li>
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">Food</a>
                                                </li>
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">New year</a>
                                                </li>
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">Summer</a>
                                                </li>
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">Travel</a>
                                                </li>
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">Allgemein</a>
                                                </li>
                                                <li className="border-main solid border-[2px] p-[20px] rounded-[10px]">
                                                        <a href="http://">Other</a>
                                                </li>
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
                                            <button type="submit" className="w-full bg-main py-[18px] rounded-[10px] text-white uppercase font-[700]">
                                                    Subscribe
                                            </button>
                                        </div>
                                    </div>
                            </div>

                            <div className="bg-gray-100 px-[30px] py-[40px] rounded-[10px]">
                                    <div>
                                        <h2 className="mb-2 text-[22px] font-medium capitalize">tag</h2>
                                        <hr className="border-main solid border-[2px] w-[20%] mb-[30px]"/>
                                        <div className="w-full flex flex-wrap gap-y-3 gap-x-3 text-[14px]">
                                            <a href="http://" className="bg-white p-[10px] rounded-[8px] ">Adventure</a>
                                            <a href="http://" className="bg-white p-[10px] rounded-[8px] ">Camera</a>
                                            <a href="http://" className="bg-white p-[10px] rounded-[8px] ">Camp</a>
                                            <a href="http://" className="bg-white p-[10px] rounded-[8px] ">City</a>
                                            <a href="http://" className="bg-white p-[10px] rounded-[8px] ">Nature</a>
                                            <a href="http://" className="bg-white p-[10px] rounded-[8px] ">Summer</a>
                                        </div>
                                    </div>
                            </div>

                            
                        </div>
                    </div>
                </LayoutContainer>
              
            </div>
           

        </div>
    );
}
export default memo(DetailBlog)
