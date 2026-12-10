from fastapi import APIRouter
from services.items import load
router = APIRouter(prefix="/items")
@router.get("/{item_id}")
def read_item(item_id: str): return load(item_id)
