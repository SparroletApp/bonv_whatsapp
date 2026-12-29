-- MySQL / MariaDB
CREATE TABLE IF NOT EXISTS call_logs (
                                         id          BIGINT       NOT NULL AUTO_INCREMENT,
                                         call_id     VARCHAR(200) NOT NULL,
    company_id  BIGINT       NOT NULL,
    phone       VARCHAR(255),
    name        VARCHAR(255),
    direction   VARCHAR(255),
    status      VARCHAR(255),
    staff_id    BIGINT,
    staff_name  VARCHAR(255),
    started_at  DATETIME(6),
    answered_at DATETIME(6),
    ended_at    DATETIME(6),
    PRIMARY KEY (id),
    UNIQUE KEY uk_call_logs_call_id (call_id),
    KEY idx_call_company_time (company_id, started_at)
    );