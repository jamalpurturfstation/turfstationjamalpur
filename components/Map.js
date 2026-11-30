import React from 'react'

const Map = () => {
    return (
        <>
            <section className='map'>
                <div className="container">
                    <h2 className='primary-heading map__heading'>Our Location</h2>
                    <div className="map__content">
                        <div className='map__skyturf'>
                            <iframe
                                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3633.286209993166!2d88.59028017441382!3d24.406122463289005!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39fbef00775a6e2d%3A0x583bce358ebf87e!2sCity%20Turf%2CRajshahi!5e0!3m2!1sen!2sbd!4v1795958026237!5m2!1sen!2sbd"
                                width="100%"
                                height="400"
                                style={{ border: 0 }}
                                allowFullScreen=""
                                loading="lazy"
                                referrerPolicy="no-referrer-when-downgrade"
                                className='map__map'
                            ></iframe>
                            <h3 className='our-turfs__turf-name'>Turf Station Jamalpur</h3>
                            <p className='our-turfs__turf-text'>Premier Football Experience in Jamalpur</p>
                        </div>
                    </div>
                </div>
            </section>

        </>
    )
}

export default Map