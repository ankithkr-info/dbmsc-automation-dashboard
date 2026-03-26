import pandas as pd
import os

path = os.path.join('data', 'Automation_tracker.xlsx')
xl = pd.ExcelFile(path)
q = pd.read_excel(xl, sheet_name='Quotation', nrows=0).columns.tolist()
s = pd.read_excel(xl, sheet_name='Sales', nrows=0).columns.tolist()

with open('headers.txt', 'w') as f:
    f.write('Quotation: ' + str(q) + '\n')
    f.write('Sales: ' + str(s) + '\n')
