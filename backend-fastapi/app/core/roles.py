from typing import Optional

ROLE_FARMER = "farmer"
ROLE_FNO_BUYER = "fno_buyer"
ROLE_TRANSPORTER = "transporter"
ROLE_COLD_STORAGE = "cold_storage"
ROLE_EQUIPMENT_RENTER = "equipment_renter"
ROLE_SOIL_LAB = "soil_lab"
ROLE_INDUSTRIALIST = "industrialist"
ROLE_PENDING = "pending"

VALID_ROLES = {
    ROLE_FARMER,
    ROLE_FNO_BUYER,
    ROLE_TRANSPORTER,
    ROLE_COLD_STORAGE,
    ROLE_EQUIPMENT_RENTER,
    ROLE_SOIL_LAB,
    ROLE_INDUSTRIALIST,
}

ROLE_LABELS = {
    ROLE_FARMER: "Farmer / Producer",
    ROLE_FNO_BUYER: "F&O / Bulk Buyer",
    ROLE_TRANSPORTER: "Transporter / Fleet Operator",
    ROLE_COLD_STORAGE: "Cold Storage Operator",
    ROLE_EQUIPMENT_RENTER: "Farm Equipment Renter",
    ROLE_SOIL_LAB: "Soil Testing Lab Owner",
    ROLE_INDUSTRIALIST: "Small Scale Industrialist",
    ROLE_PENDING: "Pending Role Setup",
}


def normalize_role(raw: Optional[str], default: str = ROLE_FARMER) -> str:
    """Map legacy business_type strings or role labels to canonical KrishiConnect roles."""
    if not raw:
        return default
    val = raw.strip().lower()

    if val in VALID_ROLES or val == ROLE_PENDING:
        return val
    if any(k in val for k in ("f&o", "fno", "buyer", "trader", "vyapari", "wholesaler", "exporter")):
        if "industrialist" in val and "buyer" not in val:
            return ROLE_INDUSTRIALIST
        return ROLE_FNO_BUYER
    if any(k in val for k in ("transporter", "transport", "logistics", "freight", "truck", "fleet")):
        return ROLE_TRANSPORTER
    if any(k in val for k in ("cold_storage", "cold storage", "cold-storage", "cold chain", "vault", "warehouse")):
        return ROLE_COLD_STORAGE
    if any(k in val for k in ("equipment", "renter", "rental", "machinery", "tractor")):
        return ROLE_EQUIPMENT_RENTER
    if any(k in val for k in ("soil", "lab", "testing")):
        return ROLE_SOIL_LAB
    if any(k in val for k in ("industrialist", "mill", "processor", "kirana", "factory")):
        return ROLE_INDUSTRIALIST
    if any(k in val for k in ("farmer", "individual", "kisan", "producer", "merchant", "fpo")):
        return ROLE_FARMER
    return default


def role_display_name(role: Optional[str]) -> str:
    canonical = normalize_role(role, default=ROLE_FARMER)
    return ROLE_LABELS.get(canonical, "Farmer / Producer")
