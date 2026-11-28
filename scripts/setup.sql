CREATE TABLE IF NOT EXISTS narudzbine (
    id BIGSERIAL PRIMARY KEY,
    ime VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    br_tel VARCHAR(50),
    datum DATE NOT NULL,
    vreme TIME NOT NULL,
    mesto TEXT,
    cena DECIMAL(10,2) DEFAULT 0,
    porudzbina JSONB NOT NULL,
    placeno BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS narudzbine_attachments (
    id BIGSERIAL PRIMARY KEY,
    narudzbina_id BIGINT NOT NULL REFERENCES narudzbine(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    stored_file_name TEXT,
    file_path TEXT,
    mime_type TEXT,
    file_size BIGINT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS obavestenja (
    id BIGSERIAL PRIMARY KEY,
    message TEXT NOT NULL,
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL CHECK (ends_on >= starts_on),
    revision UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO narudzbine (
    ime,
    email,
    br_tel,
    datum,
    vreme,
    mesto,
    cena,
    porudzbina,
    placeno
)
VALUES (
    'Nemanja',
    'nemanja@gmail.com',
    '061123456',
    '2026-06-15',
    '18:00',
    'Kragujevac',
    25000,
    '{"meni": "Personalizovani", "sadrzaj": ["Prasece pecenje", "Ruska salata", "Torta"], "brOsoba": 50}',
    true
) ON CONFLICT DO NOTHING;
