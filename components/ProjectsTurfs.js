import React from 'react'
import Image from 'next/image'

import SkyTurf from '@/public/images/skyturf.webp'
import TimeUpTurf from '@/public/images/timeupturf.webp'

const ProjectsTurfs = () => {
    return (
        <>
            <div className="projects__turfs">
                <div className="projects__turf">
                    <div className="projects__turf-image-wrap">
                        <Image
                            src={SkyTurf}
                            alt='City Turf Rajshahi'
                            width={500}
                            className='projects__turf-image'
                        />
                    </div>
                    <div className="projects__turf-content-wrap">
                        <h3 className='projects__turf-heading'>City Turf Rajshahi</h3>
                        <p className='projects__turf-location'>Rajshahi</p>
                        <p className='projects__turf-type'>Sports Turf</p>
                        <p className='projects__turf-est'>2024</p>
                        <p className='projects__turf-tag'>Owned & Operated by City Turf Rajshahi</p>
                    </div>
                </div>
            </div>
        </>
    )
}

export default ProjectsTurfs