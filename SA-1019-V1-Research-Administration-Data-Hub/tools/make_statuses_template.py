#!/usr/bin/env python3
"""
Make the Statuses document template (templates/Statuses template.xlsx) and its rows as JSON for the sample data.
Everything in it is an example an institution replaces with its own statuses and types.

Usage: python3 tools/make_statuses_template.py
"""
import json
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from openpyxl import Workbook
from openpyxl.styles import Font,PatternFill,Alignment,Border,Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter as L
N=300; F='Arial'; NAVY='1F3A5F'
wb=Workbook()
def style(ws,w,check):
    for j,x in enumerate(w,1): ws.column_dimensions[L(j)].width=x
    for c in ws[1]:
        c.font=Font(name=F,size=10,bold=True,color='FFFFFF');c.fill=PatternFill('solid',fgColor='6B7280' if c.column==check else NAVY);c.alignment=Alignment(wrap_text=True,vertical='center')
    ws.row_dimensions[1].height=32
    for r in ws.iter_rows(min_row=2,max_row=N,max_col=len(w)):
        for c in r: c.font=Font(name=F,size=10,color='6B7280' if c.column==check else '000000');c.alignment=Alignment(wrap_text=True,vertical='top')
    ws.auto_filter.ref=f'A1:{L(len(w))}{N}'
    k=L(check); ws.conditional_formatting.add(f'{k}2:{k}{N}',FormulaRule(formula=[f'AND({k}2<>"",{k}2<>"OK")'],fill=PatternFill('solid',bgColor='FFD6D6'),font=Font(color='9B1C1C',bold=True)))
    ws.page_setup.orientation='landscape';ws.page_setup.fitToWidth=1;ws.page_setup.fitToHeight=0;ws.sheet_properties.pageSetUpPr.fitToPage=True;ws.print_title_rows='1:1'
LISTS={'Stage':[('Pre-submission','Being prepared; the sponsor does not have it yet'),('With sponsor','Submitted; waiting for the sponsor to decide'),('Award setup','The sponsor has said yes; the award is being reviewed or set up'),('Active','The award is set up and work can go on'),('Closeout','Work has ended; final reports and invoices are under way'),('Closed','Nothing is left to do'),('Not funded','The proposal ended without an award')],
'Counts as submitted':[('Yes','Counted as submitted, if its type also counts (Types tab)'),('No','Never counted as submitted')],
'Award state':[('None','There is no award'),('Pending','An award is expected or being set up'),('Open','The award is open, even if its end date has passed'),('Closed','The award is closed')],
'Outcome':[('Undecided','No decision yet; left out of the success rate until there is one'),('Won','Counts as a success'),('Not won','Counts as not successful'),('Leave out','Counted as submitted, but never part of the success rate')],
'In use':[('Current','In use now'),('Test','Being tried out'),('Retired','No longer used, but older records may still have it')],
'Clock':[('Running','Time counts toward the team\'s target'),('On hold','Waiting on someone else; tracked separately, not counted toward the target'),('Stopped','Time is not tracked')],
'Yes or No':[('Yes',''),('No','')],
'Record':[('Submission','A type from the Submissions export'),('Award','A type from the Awards export')],
'Category':[('Original','A new proposal or award'),('Resubmission',''),('Renewal',''),('Supplement','More money or scope for an existing award'),('Continuation','The next planned period of an existing award'),('Pre-proposal','A letter of intent, white paper or pre-proposal'),('No-cost extension',''),('Correction','Fixes an earlier entry'),('Other','')],
'Counts':[('Yes','Counted'),('No','Not counted'),('Separately','Counted on its own, apart from proposals, so a pre-proposal and its full proposal are never counted as two proposals')]}
# ---- Read me
ws=wb.active;ws.title='Read me'
S=[('h','Statuses: what each status and type means'),
('p','This file tells the Data Hub what your research administration system\'s statuses and types mean: which records count, whether an award is open or closed, who has a record now, and how long each step should take. It holds no proposals or awards. Keep it as a live Google Sheet and the Data Hub reads the latest version.'),
('s','Two files, two purposes'),
('p','Statuses (this file): definitions and routing. You maintain it by hand.'),
('p','Status History: every status each proposal or award has had, with dates. Your system exports it. See "Status History_MM-DD-YYYY.csv".'),
('s','How to fill it in'),
('p','1. The rows in this file are examples. Replace them with your own.'),
('p','2. Statuses tab: add one row for every status your system uses, spelled exactly as it is exported. Include retired ones that older records still have.'),
('p','3. Sub-statuses: if a status has sub-statuses, keep a row for the status itself with System sub-status blank, then add one row for each sub-status. A cell left blank on a sub-status row takes the value from the status row.'),
('p','4. If your system has no separate sub-status field and puts everything in one name, such as "Award Hold - Sponsor", type that full name under System status. Then use Dashboard status and Dashboard sub-status to show it as "Award in Review" and "Waiting on sponsor".'),
('p','5. Workflows tab: list the steps of each workflow in order. The same status can be a step in several workflows, with its own team and target in each.'),
('p','6. Types tab: list every submission type and award type, and say whether it counts.'),
('p','7. Fix anything the Check columns do not mark OK. The Lists tab explains every choice.'),
('s','How a record is counted'),
('p','A submission counts when its status says "Counts as submitted: Yes" and its type counts. An award counts when its type counts.'),
('p','Success rate = Won ÷ (Won + Not won). Undecided and Leave out are not part of it.'),
('p','Pre-proposals are marked "Separately": they have their own count and are never part of proposals submitted.'),
('p','A status or type that is missing from this file is reported on the Checks tab. The Data Hub never guesses.'),
('s','How to change a rule without changing past numbers'),
('p','1. On the old row, type the last day it applies in "Effective to".'),
('p','2. Add a new row for the same status or type with the new answer, and type the first day it applies in "Effective from".'),
('p','Each proposal or award keeps the row that was in effect on its submission or award date. Leave both dates blank for a rule that has always applied. If you change an answer on an existing row instead, past numbers change too, and the Data Hub says so.'),
('s','Please keep'),
('p','The tab names and column headings. The Data Hub looks for them. You can reorder rows, and add columns at the end.')]
ws.column_dimensions['A'].width=110;ws.sheet_view.showGridLines=False
for i,(k,t) in enumerate(S,1):
    c=ws.cell(i,1,t);c.font=Font(name=F,size={'h':16,'s':12,'p':10}[k],bold=k!='p',color=NAVY if k!='p' else '000000');c.alignment=Alignment(wrap_text=True,vertical='center' if k!='p' else 'top')
    ws.row_dimensions[i].height={'h':30,'s':26}.get(k,14*(-(-len(t)//112))+4)
ws.page_setup.fitToWidth=1;ws.page_setup.fitToHeight=0;ws.sheet_properties.pageSetUpPr.fitToPage=True
# ---- Statuses
st=wb.create_sheet('Statuses');H=['System status','System sub-status','Dashboard status','Dashboard sub-status','Meaning','Stage','Counts as submitted','Award state','Outcome','In use','Effective from','Effective to','Notes','Check']
st.append(H)
def a(s,sub,m,stage='',c='',aw='',o='',use='Current',ds='',dd='',n=''): st.append([x or None for x in (s,sub,ds,dd,m,stage,c,aw,o,use,'','',n)])
a('Proposal in Development','','The proposal is being written','Pre-submission','No','None','Undecided')
a('Ready to Submit','','Approved inside the institution; not yet sent to the sponsor','Pre-submission','No','None','Undecided')
a('Not Submitted','','The proposal was dropped before it was sent','Not funded','No','None','Leave out')
a('Submitted to Sponsor','','The sponsor has the proposal and has not decided','With sponsor','Yes','None','Undecided')
a('Withdrawn','','Taken back after it was submitted','Not funded','Yes','None','Leave out',n='Choose Not won if your office treats a withdrawal as unsuccessful')
a('Pre-Proposal Not Selected','','The sponsor did not invite a full proposal','Not funded','Yes','None','Not won')
a('Not Funded','','The sponsor declined the proposal','Not funded','Yes','None','Not won')
a('Determined to be a Gift','','Handled as a gift, not as a sponsored project','Not funded','Yes','None','Leave out')
a('Award Anticipated','','The sponsor has said an award is coming; nothing has arrived','With sponsor','Yes','Pending','Undecided')
a('Award in Review','','The award has arrived and its terms are being reviewed','Award setup','Yes','Pending','Won')
a('Award in Review','Grants and Contracts Officer Review','The grants and contracts officer is reviewing the terms')
a('Award in Review','General Counsel Review','General counsel is reviewing the terms')
a('Award in Review','Waiting on Sponsor','The sponsor needs to answer or make a change')
a('Award in Review','Waiting on PI','The principal investigator needs to answer or approve')
a('Award Setup','','The account and budget are being set up in the financial system','Award setup','Yes','Pending','Won')
a('Awarded','','The award is set up and active','Active','Yes','Open','Won')
a('Modification in Review','','A change to an active award is being reviewed','Active','Yes','Open','Won')
a('Modification in Review','General Counsel Review','General counsel is reviewing the change')
a('Modification Hold - Sponsor','','The sponsor needs to answer about a change','Active','Yes','Open','Won',ds='Modification in Review',dd='Waiting on Sponsor',n='Example of a system that puts the status and sub-status in one name')
a('Modification Setup','','The change is being entered in the financial system','Active','Yes','Open','Won')
a('Closeout in Progress','','The award has ended; final reports and invoices are under way','Closeout','Yes','Open','Won')
a('Closed','','Closeout is finished','Closed','Yes','Closed','Won')
a('Converted to Another Record','','Replaced by another record, which is counted instead','Not funded','No','None','Leave out',use='Retired')
# ---- Workflows
wf=wb.create_sheet('Workflows');wf.append(['Workflow','Step','System status','System sub-status','Team','Clock','Waiting on','Target days','Next steps','Ends the workflow','Effective from','Effective to','Notes','Check'])
G,FT,O='Grants and contracts','Post-award finance','General counsel'
for r in [
['Proposal',1,'Proposal in Development','','Pre-award','Stopped','','','2, 3','No',''],['Proposal',2,'Ready to Submit','','Pre-award','Running','',2,'3, 4','No',''],['Proposal',3,'Not Submitted','','','Stopped','','','','Yes',''],['Proposal',4,'Submitted to Sponsor','','','Stopped','Sponsor','','','Yes','The office\'s work on the proposal is done'],
['New award',1,'Award in Review','',G,'Running','',10,'2, 3, 4, 5, 6','No','Used when no sub-status is given'],['New award',2,'Award in Review','Grants and Contracts Officer Review',G,'Running','',10,'3, 4, 5, 6','No',''],['New award',3,'Award in Review','General Counsel Review',O,'Running','',5,'2, 4','No',''],
['New award',4,'Award in Review','Waiting on Sponsor',G,'On hold','Sponsor','','2, 3','No',''],['New award',5,'Award in Review','Waiting on PI',G,'On hold','PI','','2','No',''],['New award',6,'Award Setup','',FT,'Running','',3,'7','No',''],['New award',7,'Awarded','','','Stopped','','','','Yes',''],
['Modification',1,'Modification in Review','',G,'Running','',10,'2, 3, 4','No',''],['Modification',2,'Modification in Review','General Counsel Review',O,'Running','',5,'1, 3','No',''],['Modification',3,'Modification Hold - Sponsor','',G,'On hold','Sponsor','','1, 2','No',''],['Modification',4,'Modification Setup','',FT,'Running','',3,'5','No',''],['Modification',5,'Awarded','','','Stopped','','','','Yes',''],
['Closeout',1,'Closeout in Progress','',FT,'Running','',120,'2','No','Set your own target'],['Closeout',2,'Closed','','','Stopped','','','','Yes','']]: wf.append([x if x!='' else None for x in r[:10]+['','']+r[10:]])
# ---- Types
ty=wb.create_sheet('Types');ty.append(['Record','System type','Category','Counts','Include dollars','Include in days to award','Effective from','Effective to','Notes','Check'])
for r in [['Submission','New','Original','Yes','Yes','Yes',''],['Submission','Resubmission','Resubmission','Yes','Yes','Yes',''],['Submission','Renewal','Renewal','Yes','Yes','Yes',''],['Submission','Supplement','Supplement','Yes','Yes','No','Often comes after the first award, which would give negative days'],
['Submission','Continuation','Continuation','No','No','No',''],['Submission','Pre-Proposal','Pre-proposal','Separately','Yes','No','Has its own count, so nothing is counted twice'],['Submission','No-Cost Extension','No-cost extension','No','No','No',''],
['Award','Initial','Original','Yes','Yes','',''],['Award','Supplement','Supplement','Yes','Yes','',''],['Award','Continuation','Continuation','Yes','Yes','',''],['Award','No-Cost Extension','No-cost extension','No','Yes','',''],['Award','Correction','Correction','No','Yes','','The dollars adjust an award that is already counted']]: ty.append([x or None for x in r[:6]+['','']+r[6:]])
# ---- Lists
li=wb.create_sheet('Lists');li.append(['Column','Choice','What it means']);rng={}
for k,v in LISTS.items():
    s=li.max_row+1
    for x in v: li.append([k,x[0],x[1] or None])
    rng[k]=f'Lists!$B${s}:$B${li.max_row}'
for c in li[1]: c.font=Font(name=F,size=10,bold=True,color='FFFFFF');c.fill=PatternFill('solid',fgColor=NAVY)
for r in li.iter_rows(min_row=2):
    for c in r:c.font=Font(name=F,size=10);c.alignment=Alignment(wrap_text=True,vertical='top')
for l,w in zip('ABC',(24,24,90)):li.column_dimensions[l].width=w
li.freeze_panes='A2'
# ---- checks: SUMPRODUCT compares text exactly (no wildcard surprises from * or ? in a status name)
A,B=f'$A$2:$A${N}',f'$B$2:$B${N}';SA,SB=f'Statuses!{A}',f'Statuses!{B}'
def same(fr,to,i):
    """Rows whose period overlaps row i (blank = no limit)."""
    F_,T_=f'${fr}$2:${fr}${N}',f'${to}$2:${to}${N}'
    return f'(({F_}="")+(${to}{i}="")+({F_}<=${to}{i})>0)*(({T_}="")+(${fr}{i}="")+({T_}>=${fr}{i})>0)'
def order(fr,to,i): return f'AND({fr}{i}<>"",{to}{i}<>"",{fr}{i}>{to}{i})'
D1,D2='The dates are the wrong way round','Two rows apply at the same time'
for i in range(2,N+1):
    need=f'OR(E{i}="",F{i}="",G{i}="",H{i}="",I{i}="",J{i}="")'
    st[f'N{i}']=f'=IF(A{i}="",IF(COUNTA(B{i}:J{i})>0,"Add the system status",""),IF({order("K","L",i)},"{D1}",IF(SUMPRODUCT(({A}=A{i})*({B}=B{i})*{same("K","L",i)})>1,"{D2}",IF(B{i}="",IF({need},"Fill in the blanks","OK"),IF(AND(SUMPRODUCT(({A}=A{i})*({B}=""))=0,{need}),"Add a row for the status itself","OK")))))'
    C,D=f'$C$2:$C${N}',f'$D$2:$D${N}'
    wf[f'N{i}']=f'=IF(COUNTA(A{i}:J{i})=0,"",IF(OR(A{i}="",B{i}="",C{i}="",F{i}="",J{i}=""),"Fill in the blanks",IF({order("K","L",i)},"{D1}",IF(SUMPRODUCT(({SA}=C{i})*({SB}=D{i}))=0,"Not on the Statuses tab",IF(SUMPRODUCT(({A}=A{i})*({C}=C{i})*({D}=D{i})*{same("K","L",i)})>1,"{D2}",IF(SUMPRODUCT(({A}=A{i})*({B}=B{i})*{same("K","L",i)})>1,"Step number used twice","OK"))))))'
    ty[f'J{i}']=f'=IF(COUNTA(A{i}:F{i})=0,"",IF(OR(A{i}="",B{i}="",C{i}="",D{i}="",E{i}="",AND(A{i}="Submission",F{i}="")),"Fill in the blanks",IF({order("G","H",i)},"{D1}",IF(SUMPRODUCT(({A}=A{i})*({B}=B{i})*{same("G","H",i)})>1,"{D2}","OK"))))'
def dv(ws,cols):
    for c,k in cols.items():
        d=DataValidation(type='list',formula1='='+rng[k],allow_blank=True,showErrorMessage=True,error='Choose a value from the list (see the Lists tab).',errorTitle='Not on the list');ws.add_data_validation(d);d.add(f'{c}2:{c}{N}')
dv(st,{'F':'Stage','G':'Counts as submitted','H':'Award state','I':'Outcome','J':'In use'});dv(wf,{'F':'Clock','J':'Yes or No'});dv(ty,{'A':'Record','C':'Category','D':'Counts','E':'Yes or No','F':'Yes or No'})
style(st,(30,34,24,24,50,16,13,12,13,11,13,13,40,30),14);st.freeze_panes='C2'
style(wf,(16,8,30,34,22,12,14,10,16,12,13,13,38,30),14);wf.freeze_panes='C2'
style(ty,(14,26,20,14,12,16,13,13,54,30),10);ty.freeze_panes='C2'
for x in wf[f'I2:I{N}']:x[0].number_format='@'
DATE='yyyy-mm-dd'
for w,cs in ((st,'KL'),(wf,'KL'),(ty,'GH')):
    for c in cs:
        for x in w[f'{c}2:{c}{N}']: x[0].number_format=DATE
        d=DataValidation(type='date',operator='greaterThan',formula1='1',allow_blank=True,showErrorMessage=True,error='Type a date, such as 2026-07-01.',errorTitle='Not a date');w.add_data_validation(d);d.add(f'{c}2:{c}{N}')
os.makedirs(os.path.join(ROOT,'templates'),exist_ok=True)
wb.save(os.path.join(ROOT,'templates','Statuses template.xlsx'))
rows={}
for w in (st,ty,wf):
    n=w.max_column-1
    rows[w.title]=[['' if c.value is None else c.value for c in r[:n]] for r in w.iter_rows(max_row=N) if r[0].value]
# The sample exports spell this type without a hyphen.
rows['Types'] += [['Award','No Cost Extension','No-cost extension','No','Yes','','','','Another spelling of the same type']]
json.dump(rows,open(os.path.join(ROOT,'tools','statuses_sample.json'),'w',encoding='utf-8'),indent=0,ensure_ascii=False)
print({k:len(v)-1 for k,v in rows.items()})
