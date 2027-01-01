-- Family Tree tables. Safe to import again: existing tables are kept.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
    email VARCHAR(190) NOT NULL PRIMARY KEY,
    created_at INT UNSIGNED NOT NULL,
    last_login INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One waiting login code per email. Only a hash of the code is kept.
CREATE TABLE IF NOT EXISTS login_codes (
    email VARCHAR(190) NOT NULL PRIMARY KEY,
    code_hash CHAR(64) NOT NULL,
    expires_at INT UNSIGNED NOT NULL,
    tries INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    email VARCHAR(190) NOT NULL,
    expires_at INT UNSIGNED NOT NULL,
    KEY email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS families (
    id CHAR(32) NOT NULL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    rev INT UNSIGNED NOT NULL DEFAULT 0,
    created_at INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- An invited person is a member from the start; they get in by proving the email.
CREATE TABLE IF NOT EXISTS members (
    family_id CHAR(32) NOT NULL,
    email VARCHAR(190) NOT NULL,
    role VARCHAR(10) NOT NULL,
    me_person VARCHAR(40) NOT NULL DEFAULT '',
    PRIMARY KEY (family_id, email),
    KEY email (email),
    CONSTRAINT members_family FOREIGN KEY (family_id) REFERENCES families (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- type is person, marriage, event, photo or friend; data holds its details as JSON.
CREATE TABLE IF NOT EXISTS records (
    family_id CHAR(32) NOT NULL,
    id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    type VARCHAR(10) NOT NULL,
    rev INT UNSIGNED NOT NULL,
    data MEDIUMTEXT NOT NULL,
    updated_by VARCHAR(190) NOT NULL,
    updated_at INT UNSIGNED NOT NULL,
    PRIMARY KEY (family_id, id),
    CONSTRAINT records_family FOREIGN KEY (family_id) REFERENCES families (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Counts recent requests, to slow down guessing and mail abuse.
CREATE TABLE IF NOT EXISTS hits (
    k CHAR(64) NOT NULL,
    at INT UNSIGNED NOT NULL,
    KEY k_at (k, at),
    KEY at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
