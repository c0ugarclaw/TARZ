from typing import List, Optional
from pydantic import BaseModel


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    question: str
    history: Optional[List[ChatMessage]] = []
    notebook_id: str
    model: Optional[str] = None
    temperature: float = 0.2
    web_search: bool = False
    web_query: Optional[str] = ""


class QuizRequest(BaseModel):
    notebook_id: str
    num_questions: int = 5
    topic: Optional[str] = ""
    model: Optional[str] = None


class DeleteSourcesRequest(BaseModel):
    notebook_id: str
    filenames: List[str]


class PullModelRequest(BaseModel):
    model: str