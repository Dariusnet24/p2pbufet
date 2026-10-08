-- ================================================================
-- MIGRACIÓN v2 → v3
-- Ejecuta DESPUÉS de schema.sql
-- Conserva datos existentes y agrega las nuevas estructuras
-- ================================================================

USE `p2pburot`;

-- 1. Agregar nuevos valores al enum de case_type
ALTER TABLE `cases`
MODIFY COLUMN `case_type` ENUM(
  'CITACION_CICPC','CITACION_FISCALIA','BLOQUEO_BANCARIO',
  'P2P_OTC_DISPUTA','BLINDAJE_CONTRACTUAL','ASESORIA_EXPRESS',
  'DESBLOQUEO_BANCARIO','ACADEMIA','ESCRITO_JUDICIAL','OTRO'
) NOT NULL DEFAULT 'OTRO';

-- 2. Migrar estados viejos a nuevos
ALTER TABLE `cases`
MODIFY COLUMN `status` ENUM(
  'PENDIENTE_ASIGNACION','EN_REVISION','ASIGNADO','EN_PROGRESO',
  'ESPERANDO_CLIENTE','CONCLUIDO','ARCHIVADO'
) NOT NULL DEFAULT 'PENDIENTE_ASIGNACION';

-- 3. Migrar casos existentes: los "EN_REVISION" pasan a "PENDIENTE_ASIGNACION"
UPDATE `cases` SET `status` = 'PENDIENTE_ASIGNACION' 
WHERE `status` = 'EN_REVISION' AND `lawyer_id_old` IS NULL;

-- 4. Agregar columna a payment_orders
ALTER TABLE `payment_orders`
ADD COLUMN `is_opening_fee` TINYINT(1) NOT NULL DEFAULT 0 
AFTER `rate_used`;

-- 5. Crear tabla de asignaciones (si no existe)
-- (ya la crea schema.sql con IF NOT EXISTS)

-- 6. Insertar setting de pagos y cobros por defecto
INSERT INTO `app_settings` (`setting_key`, `value_json`, `is_encrypted`)
VALUES (
  'payments',
  '{"exchange_rate_bs_per_usd":0,
    "opening_fee_usd":10,
    "PAGO_MOVIL":{"enabled":false,
      "instructions":{"bank":"","phone":"","id_number":"","holder":""}},
    "TRANSFERENCIA":{"enabled":false,
      "instructions":{"bank":"","account_number":"","account_type":"CORRIENTE",
                      "id_number":"","holder":"","email":""}},
    "BINANCE_PAY":{"enabled":false,
      "instructions":{"binance_pay_id":"","binance_email":""}},
    "services_pricing":{
      "CITACION_CICPC":0,
      "CITACION_FISCALIA":0,
      "BLOQUEO_BANCARIO":0,
      "P2P_OTC_DISPUTA":0,
      "BLINDAJE_CONTRACTUAL":0,
      "ASESORIA_EXPRESS":50,
      "DESBLOQUEO_BANCARIO":0,
      "ACADEMIA":0,
      "ESCRITO_JUDICIAL":0,
      "OTRO":0
    }}',
  0
)
ON DUPLICATE KEY UPDATE setting_key = setting_key;
