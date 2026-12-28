CREATE TABLE IF NOT EXISTS push_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    codigo_acompanhamento VARCHAR(20) NOT NULL,
    endpoint VARCHAR(1000) NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    ultimo_marco_notificado VARCHAR(30),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT uk_push_codigo_endpoint UNIQUE (codigo_acompanhamento, endpoint)
);
CREATE INDEX IF NOT EXISTS idx_push_codigo ON push_subscriptions (codigo_acompanhamento);