import argparse
import os
import sys

# Ensure project root is importable when executed directly
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.services.pdf_ingestor import index_pdf_file


def main():
    parser = argparse.ArgumentParser(description="Batch-index PDFs into a TARZ notebook.")
    parser.add_argument("pdf_path", help="Path to PDF file or directory of PDFs")
    parser.add_argument("--notebook", default="default", help="Target notebook ID")
    args = parser.parse_args()

    targets = []
    if os.path.isdir(args.pdf_path):
        targets = [
            os.path.join(args.pdf_path, f)
            for f in os.listdir(args.pdf_path)
            if f.lower().endswith(".pdf")
        ]
    elif os.path.isfile(args.pdf_path):
        targets = [args.pdf_path]
    else:
        print(f"Path not found: {args.pdf_path}")
        sys.exit(1)

    for path in targets:
        count = index_pdf_file(path, args.notebook)
        print(f"[OK] Indexed {os.path.basename(path)} -> {count} chunks (notebook: {args.notebook})")


if __name__ == "__main__":
    main()