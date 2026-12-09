import os
import fitz  # PyMuPDF
from tqdm import tqdm
from rapidocr_onnxruntime import RapidOCR
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_ollama import OllamaEmbeddings
from langchain_qdrant import QdrantVectorStore
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams

DATA_DIR = "./data"
DB_PATH = "./qdrant_db"
COLLECTION_NAME = "tarz_syllabus"
EMBEDDING_MODEL = "nomic-embed-text"
EMBEDDING_DIM = 768
OLLAMA_BASE_URL = "http://localhost:11434"


def extract_page_text(page: fitz.Page, ocr_engine: RapidOCR) -> str:
    # Fast path: digital text (<1ms)
    text = page.get_text("text").strip()
    if len(text) >= 30:
        return text

    # OCR path: 150 DPI grayscale for scanned pages
    pix = page.get_pixmap(dpi=150, colorspace=fitz.csGRAY)
    result, _ = ocr_engine(pix.tobytes("png"))
    return "\n".join(line[1] for line in result) if result else ""


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    pdf_files = [f for f in os.listdir(DATA_DIR) if f.lower().endswith(".pdf")]
    if not pdf_files:
        print(f"Put your PDF files inside '{DATA_DIR}' and run again.")
        return

    print("Loading Ollama Embeddings & RapidOCR...")
    embeddings = OllamaEmbeddings(model=EMBEDDING_MODEL, base_url=OLLAMA_BASE_URL)
    ocr_engine = RapidOCR()
    splitter = RecursiveCharacterTextSplitter(chunk_size=600, chunk_overlap=80)

    raw_docs = []
    for filename in pdf_files:
        doc = fitz.open(os.path.join(DATA_DIR, filename))
        with tqdm(total=len(doc), desc=filename[:30], unit="page", ncols=90) as pbar:
            for idx, page in enumerate(doc):
                text = extract_page_text(page, ocr_engine)
                if text.strip():
                    raw_docs.append(
                        Document(
                            page_content=text,
                            metadata={"file_name": filename, "page": idx + 1},
                        )
                    )
                pbar.update(1)

    chunks = splitter.split_documents(raw_docs)
    if not chunks:
        print("No readable text found in PDFs.")
        return

    client = QdrantClient(path=DB_PATH)
    if not client.collection_exists(COLLECTION_NAME):
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
        )

    vector_store = QdrantVectorStore(
        client=client,
        collection_name=COLLECTION_NAME,
        embedding=embeddings,
    )

    print(f"Indexing {len(chunks)} chunks into Qdrant...")
    vector_store.add_documents(chunks)
    print("Done! Syllabus indexed successfully.")


if __name__ == "__main__":
    main()