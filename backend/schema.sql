-- ================================================================
-- PLATAFORMA LEGAL CRIPTO-P2P · Schema v2.0
-- MySQL 8.x / MariaDB 10.5+ · utf8mb4
-- ================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET time_zone = '+00:00';

CREATE DATABASE IF NOT EXISTS `railway_legal_db`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `railway_legal_db`;

-- 1. USERS
CREATE TABLE `users` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email`           VARCHAR(180) NOT NULL,
  `password_hash`   VARCHAR(255) NOT NULL,
  `full_name`       VARCHAR(150) NOT NULL,
  `phone`           VARCHAR(30)  DEFAULT NULL,
  `document_id`     VARCHAR(40)  DEFAULT NULL,
  `role`            ENUM('client','lawyer','admin') NOT NULL DEFAULT 'client',
  `is_active`       TINYINT(1) NOT NULL DEFAULT 1,
  `totp_secret`     VARCHAR(64)  DEFAULT NULL,
  `totp_enabled`    TINYINT(1) NOT NULL DEFAULT 0,
  `last_login_at`   DATETIME DEFAULT NULL,
  `created_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. CASES
CREATE TABLE `cases` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_code`      VARCHAR(30) NOT NULL,
  `client_id`      BIGINT UNSIGNED NOT NULL,
  `lawyer_id`      BIGINT UNSIGNED DEFAULT NULL,
  `title`          VARCHAR(200) NOT NULL,
  `description`    TEXT,
  `case_type`      ENUM('CITACION_CICPC','CITACION_FISCALIA','BLOQUEO_BANCARIO',
                        'P2P_OTC_DISPUTA','BLINDAJE_CONTRACTUAL','ASESORIA_EXPRESS','OTRO')
                    NOT NULL DEFAULT 'OTRO',
  `priority`       ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  `status`         ENUM('EN_REVISION','ESCRITO_REDACTADO','ASISTENCIA_PROGRAMADA',
                        'EN_ESPERA_RESPUESTA','CONCLUIDO','ARCHIVADO')
                    NOT NULL DEFAULT 'EN_REVISION',
  `is_classified`  TINYINT(1) NOT NULL DEFAULT 1,
  `opened_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `closed_at`      DATETIME DEFAULT NULL,
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cases_code` (`case_code`),
  KEY `idx_cases_client` (`client_id`),
  KEY `idx_cases_lawyer` (`lawyer_id`),
  KEY `idx_cases_status` (`status`),
  KEY `idx_cases_priority` (`priority`),
  CONSTRAINT `fk_cases_client`
    FOREIGN KEY (`client_id`) REFERENCES `users`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_cases_lawyer`
    FOREIGN KEY (`lawyer_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. CASE_UPDATES
CREATE TABLE `case_updates` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_id`    BIGINT UNSIGNED NOT NULL,
  `author_id`  BIGINT UNSIGNED NOT NULL,
  `update_type` ENUM('NOTA','CAMBIO_ESTATUS','ESCRITO','LLAMADA','REUNION','DOCUMENTO')
                 NOT NULL DEFAULT 'NOTA',
  `content`    TEXT NOT NULL,
  `is_internal` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_updates_case` (`case_id`),
  KEY `idx_updates_author` (`author_id`),
  CONSTRAINT `fk_updates_case`
    FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_updates_author`
    FOREIGN KEY (`author_id`) REFERENCES `users`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. APPOINTMENTS
CREATE TABLE `appointments` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_id`         BIGINT UNSIGNED DEFAULT NULL,
  `client_id`       BIGINT UNSIGNED NOT NULL,
  `lawyer_id`       BIGINT UNSIGNED DEFAULT NULL,
  `appointment_type` ENUM('ZOOM','PRESENCIAL_CICPC_FISCALIA',
                          'PRESENCIAL_BANCO','PRESENCIAL_SEDE')
                    NOT NULL,
  `title`           VARCHAR(200) NOT NULL,
  `zoom_url`        VARCHAR(500) DEFAULT NULL,
  `zoom_meeting_id` VARCHAR(80)  DEFAULT NULL,
  `zoom_password`   VARCHAR(80)  DEFAULT NULL,
  `agency_name`     VARCHAR(200) DEFAULT NULL,
  `agency_address`  VARCHAR(300) DEFAULT NULL,
  `agency_city`     VARCHAR(100) DEFAULT NULL,
  `scheduled_at`    DATETIME NOT NULL,
  `duration_min`    SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  `status`          ENUM('PROGRAMADA','CONFIRMADA','EN_CURSO','COMPLETADA',
                         'REPROGRAMADA','CANCELADA','NO_ASISTIO')
                    NOT NULL DEFAULT 'PROGRAMADA',
  `notes`           TEXT,
  `created_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_appt_client`  (`client_id`),
  KEY `idx_appt_lawyer`  (`lawyer_id`),
  KEY `idx_appt_case`    (`case_id`),
  KEY `idx_appt_date`    (`scheduled_at`),
  KEY `idx_appt_type`    (`appointment_type`),
  KEY `idx_appt_status`  (`status`),
  CONSTRAINT `fk_appt_case`
    FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_appt_client`
    FOREIGN KEY (`client_id`) REFERENCES `users`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_appt_lawyer`
    FOREIGN KEY (`lawyer_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. DOCUMENTS
CREATE TABLE `documents` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_id`        BIGINT UNSIGNED DEFAULT NULL,
  `appointment_id` BIGINT UNSIGNED DEFAULT NULL,
  `uploaded_by`    BIGINT UNSIGNED NOT NULL,
  `doc_type`       ENUM('CITACION_CICPC','CITACION_FISCALIA','COMPROBANTE_BANCARIO',
                        'CONTRATO','NDA','ESCRITO','EVIDENCIA_P2P','OTRO')
                    NOT NULL DEFAULT 'OTRO',
  `original_name`  VARCHAR(255) NOT NULL,
  `mime_type`      VARCHAR(100) NOT NULL,
  `file_size_kb`   INT UNSIGNED DEFAULT NULL,
  `imgbb_id`       VARCHAR(80)  DEFAULT NULL,
  `imgbb_url`      VARCHAR(500) NOT NULL,
  `imgbb_display_url` VARCHAR(500) DEFAULT NULL,
  `imgbb_delete_url`  VARCHAR(500) DEFAULT NULL,
  `imgbb_thumb_url`   VARCHAR(500) DEFAULT NULL,
  `is_visible_to_client` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_docs_case`        (`case_id`),
  KEY `idx_docs_appt`        (`appointment_id`),
  KEY `idx_docs_uploader`    (`uploaded_by`),
  KEY `idx_docs_type`        (`doc_type`),
  CONSTRAINT `fk_docs_case`
    FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_docs_appt`
    FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_docs_uploader`
    FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. PAYMENT_ORDERS
CREATE TABLE `payment_orders` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`           BIGINT UNSIGNED NOT NULL,
  `case_id`           BIGINT UNSIGNED DEFAULT NULL,
  `concept`           VARCHAR(200) NOT NULL,
  `method`            ENUM('PAGO_MOVIL','TRANSFERENCIA','BINANCE_PAY') NOT NULL,
  `amount_usd`        DECIMAL(12,2) NOT NULL,
  `amount_bs`         DECIMAL(14,2) DEFAULT NULL,
  `rate_used`         DECIMAL(12,4) DEFAULT NULL,
  `status`            ENUM('PENDIENTE','REPORTADO','APROBADO','RECHAZADO','EXPIRADO')
                      NOT NULL DEFAULT 'PENDIENTE',
  `payment_instructions` JSON NULL,
  `reference`         VARCHAR(120) DEFAULT NULL,
  `binance_pay_id`    VARCHAR(60)  DEFAULT NULL,
  `proof_document_id` BIGINT UNSIGNED DEFAULT NULL,
  `paid_at`           DATETIME DEFAULT NULL,
  `reported_at`       DATETIME DEFAULT NULL,
  `reviewed_by`       BIGINT UNSIGNED DEFAULT NULL,
  `reviewed_at`       DATETIME DEFAULT NULL,
  `review_note`       TEXT,
  `expires_at`        DATETIME DEFAULT NULL,
  `created_at`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                      ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_po_user`   (`user_id`),
  KEY `idx_po_case`   (`case_id`),
  KEY `idx_po_status` (`status`),
  KEY `idx_po_method` (`method`),
  CONSTRAINT `fk_po_user`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_po_case`
    FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_po_proof`
    FOREIGN KEY (`proof_document_id`) REFERENCES `documents`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_po_reviewer`
    FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. APP_SETTINGS
CREATE TABLE `app_settings` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key`   VARCHAR(80) NOT NULL,
  `value_json`    MEDIUMTEXT NOT NULL,
  `is_encrypted`  TINYINT(1) NOT NULL DEFAULT 0,
  `updated_by`    BIGINT UNSIGNED DEFAULT NULL,
  `created_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                  ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settings_key` (`setting_key`),
  CONSTRAINT `fk_settings_user`
    FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. AUDIT_LOG
CREATE TABLE `audit_log` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED DEFAULT NULL,
  `action`     VARCHAR(80) NOT NULL,
  `entity`     VARCHAR(50) DEFAULT NULL,
  `entity_id`  BIGINT UNSIGNED DEFAULT NULL,
  `ip_address` VARCHAR(45) DEFAULT NULL,
  `user_agent` VARCHAR(255) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_user`   (`user_id`),
  KEY `idx_audit_action` (`action`),
  KEY `idx_audit_date`   (`created_at`),
  CONSTRAINT `fk_audit_user`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;