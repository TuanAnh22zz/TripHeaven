import { memo, FC, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight } from '@fortawesome/free-solid-svg-icons';

// @ts-ignore
import LayoutContainer from '../All/LayoutContainer';
import destinationService from '../../services/destination.service';

const DESTINATIONS_PER_PAGE = 6;

export interface DestinationType {
    destination_id: number;
    name: string;
    slug: string;
    thumbnail_url: string | null;
}

interface InfoDestinationProps {
    destination: DestinationType;
}

const InfoDestination: FC<InfoDestinationProps> = ({ destination }) => (
    <Link to={`/destinations/${destination.slug}/tours`}className="group block transform hover:-translate-y-2 transition-transform duration-300">
        <div className="overflow-hidden rounded-2xl shadow-lg">
            <img 
                src={destination.thumbnail_url || 'https://via.placeholder.com/386x405.png?text=Trip+Haven'} 
                alt={destination.name}
                className="w-full h-[405px] object-cover group-hover:scale-110 transition-transform duration-500 ease-in-out"
            />
        </div>
        <div className="font-bold text-xl pt-4 flex items-center text-gray-800 group-hover:text-main transition-colors">
            <span>{destination.name}</span>
            <FontAwesomeIcon icon={faArrowRight} className="ml-2 text-base opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all duration-300" />
        </div>
    </Link>
);
    
function ListDestination() {
    const [destinations, setDestinations] = useState<DestinationType[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        const fetchDestinations = async () => {
            try {
                const data = await destinationService.getAllDestinations();
                setDestinations(data);
                setError(null);
            } catch (err: any) { 
                console.error("Failed to fetch destinations from component:", err);
                const errorMessage = err.response?.data?.message || err.message || "Could not load destinations.";
                setError(errorMessage);
            } finally {
                setIsLoading(false);
            }
        };

        fetchDestinations();
    }, []); 

    const totalPages = Math.ceil(destinations.length / DESTINATIONS_PER_PAGE);
    const startIndex = (currentPage - 1) * DESTINATIONS_PER_PAGE;
    const currentDestinations = destinations.slice(startIndex, startIndex + DESTINATIONS_PER_PAGE);

    if (isLoading) {
        return (
            <LayoutContainer>
                <div className="text-center py-20">
                    <p className="text-lg font-semibold">Loading Amazing Destinations...</p>
                </div>
            </LayoutContainer>
        );
    }

    if (error) {
        return (
            <LayoutContainer>
                <div className="text-center py-20">
                    <p className="text-red-500 font-semibold">{error}</p>
                </div>
            </LayoutContainer>
        );
    }

    return (
        <div>
            <LayoutContainer>
                <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 py-12'>
                    {currentDestinations.map((item) => (
                        <InfoDestination
                            key={item.destination_id}
                            destination={item}
                        />
                    ))}
                </div>

                {totalPages > 1 && (
                    <nav aria-label="Phân trang địa điểm" className="mb-12 flex flex-wrap items-center justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => setCurrentPage((page) => page - 1)}
                            disabled={currentPage === 1}
                            className="rounded-lg border border-main px-4 py-2 text-main transition hover:bg-main hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Trước
                        </button>

                        {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                            <button
                                key={page}
                                type="button"
                                onClick={() => setCurrentPage(page)}
                                aria-current={currentPage === page ? 'page' : undefined}
                                className={`rounded-lg border border-main px-4 py-2 transition ${currentPage === page ? 'bg-main text-white' : 'text-main hover:bg-main hover:text-white'}`}
                            >
                                {page}
                            </button>
                        ))}

                        <button
                            type="button"
                            onClick={() => setCurrentPage((page) => page + 1)}
                            disabled={currentPage === totalPages}
                            className="rounded-lg border border-main px-4 py-2 text-main transition hover:bg-main hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Tiếp
                        </button>
                    </nav>
                )}
            </LayoutContainer>
        </div>
    );
}

export default memo(ListDestination)
