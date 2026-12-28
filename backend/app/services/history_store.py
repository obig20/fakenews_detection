"""Local JSON-backed analysis history with atomic writes."""

from __future__ import annotations

import json
import logging
import os
import tempfile
import threading
from pathlib import Path

from pydantic import ValidationError

from app.models.schemas import AnalysisResponse

logger = logging.getLogger("app.history")


class HistoryStoreError(RuntimeError):
    """Raised when local analysis history cannot be read or written."""


class AnalysisHistoryStore:
    """Persist analyses locally and provide filtered, paginated reads."""

    def __init__(self, path: str | Path, *, max_items: int = 1_000) -> None:
        self._path = Path(path)
        self._max_items = max_items
        self._lock = threading.RLock()
        self._records = self._read_records()

    @property
    def path(self) -> Path:
        return self._path

    def _read_records(self) -> list[AnalysisResponse]:
        if not self._path.exists():
            return []
        try:
            raw = json.loads(self._path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise HistoryStoreError(
                f"Could not read analysis history from {self._path}: {exc}"
            ) from exc
        if not isinstance(raw, list):
            raise HistoryStoreError("Analysis history file must contain a JSON array.")
        try:
            records = [AnalysisResponse.model_validate(item) for item in raw]
        except ValidationError as exc:
            raise HistoryStoreError(
                f"Analysis history contains invalid records: {exc}"
            ) from exc
        records.sort(key=lambda record: record.created_at, reverse=True)
        return records[: self._max_items]

    def _write_records_locked(self, records: list[AnalysisResponse]) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        payload = [record.model_dump(mode="json") for record in records]
        temporary_path: str | None = None
        try:
            descriptor, temporary_path = tempfile.mkstemp(
                dir=self._path.parent,
                prefix=".analyses-",
                suffix=".tmp",
            )
            with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
                json.dump(payload, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temporary_path, self._path)
            temporary_path = None
        except OSError as exc:
            raise HistoryStoreError(f"Could not save analysis history: {exc}") from exc
        finally:
            if temporary_path is not None:
                try:
                    os.unlink(temporary_path)
                except OSError:
                    pass

    def add(self, analysis: AnalysisResponse) -> None:
        with self._lock:
            if any(record.analysis_id == analysis.analysis_id for record in self._records):
                raise HistoryStoreError(f"Analysis {analysis.analysis_id!r} already exists.")
            updated = [*self._records, analysis]
            updated.sort(key=lambda record: record.created_at, reverse=True)
            updated = updated[: self._max_items]
            self._write_records_locked(updated)
            self._records = updated

    def get(self, analysis_id: str) -> AnalysisResponse | None:
        with self._lock:
            for record in self._records:
                if record.analysis_id == analysis_id:
                    return record
            return None

    def list(
        self,
        *,
        limit: int = 20,
        offset: int = 0,
        query: str | None = None,
        label: str | None = None,
    ) -> tuple[list[AnalysisResponse], int]:
        with self._lock:
            records = list(self._records)

        if label is not None:
            records = [record for record in records if record.predicted_label == label]
        if query and query.strip():
            needle = query.strip().casefold()
            records = [
                record
                for record in records
                if needle in record.headline.casefold()
                or needle in record.article.casefold()
                or needle in record.analysis_id.casefold()
                or needle in record.predicted_label.casefold()
                or needle in record.model.name.casefold()
            ]
        total = len(records)
        return records[offset : offset + limit], total

    def label_counts(self) -> dict[str, int]:
        with self._lock:
            counts = {"fake": 0, "real": 0}
            for record in self._records:
                counts[record.predicted_label] = counts.get(record.predicted_label, 0) + 1
            return counts

    def count(self) -> int:
        with self._lock:
            return len(self._records)
