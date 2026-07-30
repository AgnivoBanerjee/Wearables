#include "domain/state_machine.h"

#include "esp_log.h"

static const char *TAG = "state_machine";

static bool is_legal(conn_status_t from, conn_status_t to)
{
    switch (from) {
    case CONN_STATUS_IDLE:
        return to == CONN_STATUS_ADVERTISING;
    case CONN_STATUS_ADVERTISING:
        return to == CONN_STATUS_CONNECTED;
    case CONN_STATUS_CONNECTED:
        return to == CONN_STATUS_STREAMING || to == CONN_STATUS_DISCONNECTED;
    case CONN_STATUS_STREAMING:
        return to == CONN_STATUS_DISCONNECTED;
    case CONN_STATUS_DISCONNECTED:
        return to == CONN_STATUS_RECONNECTING || to == CONN_STATUS_ADVERTISING;
    case CONN_STATUS_RECONNECTING:
        return to == CONN_STATUS_CONNECTED || to == CONN_STATUS_DISCONNECTED;
    default:
        return false;
    }
}

void state_machine_init(connection_state_machine_t *sm, conn_status_t initial)
{
    sm->status = initial;
}

bool state_machine_transition_to(connection_state_machine_t *sm, conn_status_t target)
{
    if (!is_legal(sm->status, target)) {
        ESP_LOGE(TAG, "illegal transition %d -> %d", sm->status, target);
        return false;
    }
    sm->status = target;
    return true;
}

device_status_t state_machine_to_wire(conn_status_t status)
{
    switch (status) {
    case CONN_STATUS_ADVERTISING:
        return DEVICE_STATUS_ADVERTISING;
    case CONN_STATUS_CONNECTED:
        return DEVICE_STATUS_CONNECTED;
    case CONN_STATUS_STREAMING:
        return DEVICE_STATUS_STREAMING;
    case CONN_STATUS_RECONNECTING:
        return DEVICE_STATUS_RECONNECTING;
    case CONN_STATUS_IDLE:
        return DEVICE_STATUS_IDLE;
    default:
        ESP_LOGE(TAG, "state_machine_to_wire called with non-wire status %d", status);
        return DEVICE_STATUS_IDLE;
    }
}
