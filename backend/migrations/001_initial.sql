-- 001 Initial Wedding Vibes database schema

BEGIN;

CREATE TABLE admins (
	id SERIAL NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	password_hash VARCHAR(300) NOT NULL, 
	role VARCHAR(30) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (email)
);

CREATE TABLE bookings (
	id SERIAL NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	phone VARCHAR(60) NOT NULL, 
	photographer VARCHAR(60) NOT NULL, 
	category VARCHAR(60) NOT NULL, 
	date DATE NOT NULL, 
	message TEXT NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	slot INTEGER, 
	created TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_booking_slot UNIQUE (photographer, date, slot)
);

CREATE INDEX ix_bookings_photographer ON bookings (photographer);

CREATE INDEX ix_bookings_date ON bookings (date);

CREATE TABLE enquiries (
	id SERIAL NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	phone VARCHAR(60) NOT NULL, 
	photographer VARCHAR(60) NOT NULL, 
	category VARCHAR(60) NOT NULL, 
	date DATE, 
	message TEXT NOT NULL, 
	created TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE photos (
	id SERIAL NOT NULL, 
	category VARCHAR(60) NOT NULL, 
	url VARCHAR(500) NOT NULL, 
	alt_de VARCHAR(250) NOT NULL, 
	alt_en VARCHAR(250) NOT NULL, 
	position INTEGER NOT NULL, 
	featured BOOLEAN NOT NULL, 
	placeholder BOOLEAN NOT NULL, 
	visible BOOLEAN NOT NULL, 
	PRIMARY KEY (id)
);

CREATE INDEX ix_photos_category ON photos (category);

CREATE TABLE reviews (
	id SERIAL NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	rating INTEGER NOT NULL, 
	text TEXT NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	created TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE settings (
	key VARCHAR(60) NOT NULL, 
	value JSON NOT NULL, 
	PRIMARY KEY (key)
);

CREATE TABLE auth_sessions (
	token_hash VARCHAR(64) NOT NULL, 
	admin_id INTEGER NOT NULL, 
	expires TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (token_hash), 
	FOREIGN KEY(admin_id) REFERENCES admins (id) ON DELETE CASCADE
);

COMMIT;
