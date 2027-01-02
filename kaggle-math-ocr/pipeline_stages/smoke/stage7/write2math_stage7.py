import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch

STAGE = 7
STAGE_NAME = "final_benchmark_export"
PIPELINE_RUN_ID = "__RUN_ID__"
SIMULATE_FAILURE = "__SIMULATE_FAILURE__" == "True"
SMOKE = True
KAGGLE_OWNER = "jat24in"
KERNEL_SLUG = "write2math-smoke-stage-7"
PREV_KERNEL_SLUG = "write2math-smoke-stage-6"
BASELINE_KERNEL_SLUG = ""
STAGE_CONFIG = {'max_steps': 0, 'max_examples': 0}
HELDOUT_LABELS_JSON = r'''[{"sample_id": "76ae6f5772895616", "reference": "\\underline{\\underline{A_{\\epsilon}}}^{T}=\\underline{\\underline{A_{\\sigma}}}^{-1}"}, {"sample_id": "b53c899711ae46c4", "reference": "W^{k,p}\\subseteq W^{m,q}"}, {"sample_id": "ac89b79f0dfd659d", "reference": "[\\begin{matrix}1&0&-\\overline{c}_{D}^{T}&z_{B}\\\\ 0&I&D&b\\end{matrix}]"}, {"sample_id": "4f37d6a6c2e8b494", "reference": "b_{j}=\\int fv_{j}dx"}, {"sample_id": "ee78d704aceaa65b", "reference": "\\frac{3}{14}=0.2\\overline{142857}"}, {"sample_id": "ae12797d2903e5b1", "reference": "2\\pi^{2}k\\delta(x)\\delta(y)\\hat{z}"}, {"sample_id": "bd6cec0ebb369591", "reference": "(t^{2},t^{3})A"}, {"sample_id": "3bd97bd3c2a966b2", "reference": "P_{t,t^{\\prime}}(x|x^{\\prime})"}, {"sample_id": "e1cabeb8303a88bb", "reference": "\\Phi(h)=\\int_{0}^{h}gdz"}, {"sample_id": "73885065247201f8", "reference": "t_{ik}=\\sum_{j}c_{ij}c_{jk}"}, {"sample_id": "1b11a68006c7abc6", "reference": "0=[\\tilde{L}]_{\\times}X"}, {"sample_id": "69be8b97c5c71b33", "reference": "\\dot{\\rho}_{m}+3H\\rho_{m}=0"}, {"sample_id": "798ab2e89068035c", "reference": "\\hat{A}_{1}=x[0]"}, {"sample_id": "f6e5f8d0518642f7", "reference": "\\int_{E}f_{n}d\\mu\\rightarrow\\int_{E}fd\\mu"}, {"sample_id": "feb2817987c10bb8", "reference": "H_{0}(B^{1})=Z"}, {"sample_id": "50e280ad7593b59d", "reference": "h_{lm}^{(1)}(kr)"}, {"sample_id": "3489f86c0ce19f01", "reference": "\\{a^{n}b^{n}|n\\ge1\\}"}, {"sample_id": "d22a1376a74bde7b", "reference": "dw_{i}=\\frac{d\\Gamma}{4\\pi r}(6)"}, {"sample_id": "804a18492fd22c3b", "reference": "V_{2}=\\sum_{i=1}^{N}w_{i}^{2}"}, {"sample_id": "c13311b9cd70b12f", "reference": "Q(a)v=(v\\cdot a)a"}, {"sample_id": "5d53e0f3c9e7222f", "reference": "0.5=E[X_{1}]"}, {"sample_id": "3f1949b39a0ae788", "reference": "(\\frac{R}{M})^{j}P_{j}"}, {"sample_id": "b96648dd1688a8fb", "reference": "\\rho_{T-1}^{com}:=\\rho_{T-1}"}, {"sample_id": "c43e357dde25f0aa", "reference": "Q_{V}(\\vec{R}_{N},N|\\vec{R}_{0}.0)"}, {"sample_id": "dac43f233b70ede3", "reference": "\\prod_{n=1}^{\\infty}(1-\\frac{p}{p^{3}-1})"}, {"sample_id": "565328efd374e89f", "reference": "\\Delta_{r}G=(\\frac{\\partial G}{\\partial\\xi})_{p,T}"}, {"sample_id": "c6f7b8952be2ddc9", "reference": "\\xi=\\frac{a^{2}\\omega_{0}^{2}}{2c}x"}, {"sample_id": "202d618b2b6a07fe", "reference": "\\beta_{(s)3}<0"}, {"sample_id": "6f40efdc44cb5e53", "reference": "R=\\frac{a}{\\sqrt{3}}"}, {"sample_id": "f809f5623f425e78", "reference": "T_{j_{1}...j_{q}}^{i_{1}...i_{p}}[f]"}, {"sample_id": "d985289a65d0504b", "reference": "f(x)<f(y)"}, {"sample_id": "2c81192726c758df", "reference": "\\vec{\\beta}\\cdot\\dot{\\vec{\\beta}}=0"}, {"sample_id": "3065cb0f804a2563", "reference": "p(x)=x^{3}+2x-3"}, {"sample_id": "42cc7a0d6c117f45", "reference": "r=2M+\\rho^{2}/8M"}, {"sample_id": "d80fc0b526631ac4", "reference": "\\frac{\\partial f}{\\partial x^{\\alpha}}dx^{\\alpha}=0"}, {"sample_id": "34b722cd33826ef5", "reference": "D=(d.d.2d)^{\\frac{1}{3}}"}, {"sample_id": "825dbb9d02221675", "reference": "f(n)\\in\\tilde{O}(g(n))"}, {"sample_id": "49423329af6ab62a", "reference": "e^{-ax}x^{ax}"}, {"sample_id": "f48def9951b9fb66", "reference": "\\partial_{\\overline{z}}(E*f)=f."}, {"sample_id": "abdb7530336a4c66", "reference": "p=\\frac{NK}{2(\\begin{matrix}N\\\\ 2\\end{matrix})}"}, {"sample_id": "9e2f505f4115224e", "reference": "h([[e]]_{s})=[[e^{\\prime}]]_{s}"}, {"sample_id": "cef32fed945d95c9", "reference": "\\frac{T}{T_{i}}=\\sqrt{\\frac{M_{i}}{m_{e}}}"}, {"sample_id": "ca8c75171f780705", "reference": "\\sum_{k=0}^{m}(\\begin{matrix}m\\\\ k\\end{matrix})(\\begin{matrix}n\\\\ r+k\\end{matrix})"}, {"sample_id": "46261ef392aed8bc", "reference": "(\\frac{a}{p_{1}})=(\\frac{a}{p_{1}})=-1"}, {"sample_id": "d85805b3ee306175", "reference": "E=E_{B}(1-\\frac{d}{D})"}, {"sample_id": "a924e75b3e1e7a81", "reference": "(A|\\psi\\rangle)^{*}|\\psi\\rangle"}, {"sample_id": "0e3896999d7d83a1", "reference": "\\sum_{i=a+1}^{b}\\frac{1}{i}"}, {"sample_id": "0325d90612c71772", "reference": "\\hat{\\Sigma}_{j,/j}"}, {"sample_id": "3ecec3155ada2a51", "reference": "\\gamma_{||}|A|^{2}L"}, {"sample_id": "75921489a9442c9e", "reference": "2^{2^{\\cdot^{\\cdot^{\\cdot^{n}}}}}"}, {"sample_id": "f0d6fe0107bd030b", "reference": "(t^{2},t^{3})A"}, {"sample_id": "009d124a50399bba", "reference": "J_{i}=\\sum_{j}L_{ij}\\frac{\\partial F_{j}}{\\partial x_{j}}"}, {"sample_id": "84c3dff760a86aad", "reference": "\\phi^{\\prime}=(1-G)*\\phi"}, {"sample_id": "8067a4091fcf1fbd", "reference": "K(x,x_{i})=x_{i}^{T}x"}, {"sample_id": "1054c0b283aa2695", "reference": "k[X]=\\bigoplus_{\\lambda}k[X]_{(\\lambda)}"}, {"sample_id": "3f15fe9caabdff73", "reference": "1-\\delta+o(1)"}, {"sample_id": "97816e187258528a", "reference": "Bm=\\frac{\\tau_{y}L}{\\mu V}"}, {"sample_id": "f4beae8cfb5a96fe", "reference": "\\frac{1}{x(x-1)(x-2)}"}, {"sample_id": "a31e1bc3d3872a5a", "reference": "P(f"}, {"sample_id": "56ace379e863b1fd", "reference": "c_{1},c_{2},...\\in k"}, {"sample_id": "ce63963f5f871a4c", "reference": "S_{n}/\\sqrt{nloglogn}"}, {"sample_id": "f92d494a227b8ceb", "reference": "(s,t,f(s,t))"}, {"sample_id": "d52efcc6034bffcb", "reference": "Dx-\\frac{1}{2}x=\\frac{1}{2}e^{t}"}, {"sample_id": "bd81ee012d836490", "reference": "J_{9-p}"}, {"sample_id": "27e94939161aafb4", "reference": "\\lfloor b_{i}x\\rfloor-b_{i}x"}, {"sample_id": "80f70df7afa5572e", "reference": "\\psi_{0}\\rightarrow\\psi_{1}...\\psi_{m}"}, {"sample_id": "4b4356bc9f512e0b", "reference": "\\{F_{i};i\\in I\\}"}, {"sample_id": "4d6b1cd993ac7ee5", "reference": "Q\\otimes_{Z}G=0"}, {"sample_id": "151e919c88e5208f", "reference": "K(\\epsilon^{\\frac{1}{W}})/k"}, {"sample_id": "35acb9ffb91a2b7c", "reference": "V=f(t)=V_{0}e^{-\\frac{t}{\\tau}}"}, {"sample_id": "94a6855a63095848", "reference": "\\{C(a,b),c,d,e\\}"}, {"sample_id": "2a19c336441f025b", "reference": "f_{N}-g\\in a\\backslash b_{N}"}, {"sample_id": "4eae0db019d8bd34", "reference": "V\\oplus g_{0}\\oplus V^{*}"}, {"sample_id": "40b000ae7990e38e", "reference": "r_{i}=y_{i}-\\sum_{j=1}^{n}X_{ij}\\beta_{j}"}, {"sample_id": "41e756b74c206052", "reference": "2^{log^{*}n}"}, {"sample_id": "b2db6c201aa5e158", "reference": "\\dot{x}_{k}=h_{k}+g_{kl}\\xi_{l}"}, {"sample_id": "3fa7dac2239ab842", "reference": "1+ln\\frac{\\sigma}{\\sqrt{2}}+\\frac{\\gamma_{E}}{2}"}, {"sample_id": "39114b411229b2c1", "reference": "\\psi=[1,-1]"}, {"sample_id": "91bede94294f3cd0", "reference": "T"}, {"sample_id": "fa58f6ed528daeea", "reference": "\\hat{g}=\\frac{k}{T^{2}}"}, {"sample_id": "95ebf2af2698e103", "reference": "(\\frac{mol}{m^{2}\\cdot s})"}, {"sample_id": "d5eea43b72d41b09", "reference": "Z_{0}=\\sqrt{{R_{0}}^{2}+{X_{0}}^{2}}"}, {"sample_id": "ab8086e11dae06f3", "reference": "\\sum_{n=1}^{\\infty}|a_{n}e^{-\\lambda_{n}s}|"}, {"sample_id": "0c71f0a447899d7d", "reference": "\\eta_{+-}\\ne\\eta_{00}"}, {"sample_id": "5a81cc78ec59ecb7", "reference": "\\frac{T}{T_{i}}=\\sqrt{\\frac{M_{i}}{m_{e}}}"}, {"sample_id": "6746a02014deb857", "reference": "r=D_{K}[F(K,L)]"}, {"sample_id": "01a2f3186b7e33e1", "reference": "(2n,n,\\lambda,1)"}, {"sample_id": "fab4538f41ba637c", "reference": "N=N_{\\hat{B}}+N_{\\hat{a}}"}, {"sample_id": "df2a9e7dcc6e3e02", "reference": "a_{1}/b_{2},...,a_{n}/b_{n}"}, {"sample_id": "76793219e2739d89", "reference": "H_{A}:\\rho<\\rho_{0}"}, {"sample_id": "605d4f66ac4124fc", "reference": "\\Delta U_{system}=Q"}, {"sample_id": "e6d1c68d95484995", "reference": "u(x,0)=x^{2}(\\pi-x)"}, {"sample_id": "9d1a8df611db65b5", "reference": "y^{\\prime},y\\in S(a,b)"}, {"sample_id": "c0e11ab0df84a1be", "reference": "T_{n}^{p}I(x)=-x+n"}, {"sample_id": "191613a6c3436bc2", "reference": "0,1,3,7,15,..."}, {"sample_id": "895688f37a928de8", "reference": "FF^{\\dagger}=F^{\\dagger}F=I"}, {"sample_id": "c1f89aebe4903904", "reference": ">T_{b}"}, {"sample_id": "6da600c1fd91d69f", "reference": "\\mu(X)=\\frac{a+4b+c}{6}"}, {"sample_id": "6dde8ed3db7e9fa4", "reference": "\\varphi=\\frac{\\sqrt{5}+1}{2}"}, {"sample_id": "328ec836feae9fcf", "reference": "M_{1}\\equiv\\int d\\zeta\\frac{\\lambda(\\zeta)}{\\zeta^{2}}"}, {"sample_id": "2c09a57024d10c86", "reference": "\\chi=\\frac{n\\mu_{0}\\mu^{2}}{3k_{B}T}"}, {"sample_id": "bb0929a8fa2f03f6", "reference": "Z_{6}=Z_{3}\\times Z_{2}"}, {"sample_id": "30f5960f2c321d07", "reference": "1+3=4mod13"}, {"sample_id": "58a57d941445d3ba", "reference": "\\tau_{a}=\\tau_{s}*\\frac{N_{a}}{N_{s}}"}, {"sample_id": "83fd0dab05359c1a", "reference": "0,1,3,7,15,..."}, {"sample_id": "5d4694e35e4ebad4", "reference": "a<b>c"}, {"sample_id": "1f8c1e6019d5a81d", "reference": "E_{L}[u]=E_{M}[u]"}, {"sample_id": "4fa1af9322b10bea", "reference": "\\int\\frac{e^{-2x^{2}}}{x}"}, {"sample_id": "c6b67cd343a559c8", "reference": "\\{B^{(i)}\\}"}, {"sample_id": "89e069d269ac6255", "reference": "\\pi_{n}X=[S^{n},X]"}, {"sample_id": "28d7c244dd474980", "reference": "G^{-1}=G,G^{0}=G_{0}"}, {"sample_id": "b1b64bb7d8857b34", "reference": "**"}, {"sample_id": "52f061f9ac347a2b", "reference": "f(t)=t-sin(sint)"}, {"sample_id": "f4d814c8f8c9d258", "reference": "|T_{0}^{L}|+|T_{0}^{R}|"}, {"sample_id": "873fa8dfb4a8e067", "reference": "P(x)=|\\langle x_{0},x\\rangle|^{2}"}, {"sample_id": "8eaa5c388f9b296e", "reference": "s(t)=\\int_{0}^{t}dt^{\\prime}v(t^{\\prime})"}, {"sample_id": "492ed026f56961f1", "reference": "\\Omega=arg(-z_{2},z_{1})"}, {"sample_id": "b2aca2ef5dad3db4", "reference": "M=S^{T}AB^{-1}A^{T}S"}, {"sample_id": "2fcc797b9458378e", "reference": "F(t,x(t),\\dot{x}(t))"}, {"sample_id": "d44cac55c42ef4f6", "reference": "(\\forall)\\frac{\\forall x.\\gamma(x)}{\\gamma(x^{\\prime})}"}, {"sample_id": "edacec215584ef9c", "reference": "V_{0}\\oplus W_{0}=V_{-1}"}, {"sample_id": "3306a951927aab04", "reference": "\\bigcup_{n=1}^{\\infty}A_{n}\\in R"}, {"sample_id": "f048679d04746594", "reference": "\\frac{1}{7}+\\frac{1}{14}+\\frac{1}{28}=\\frac{1}{4}"}, {"sample_id": "e844ff2554cbcd85", "reference": "L_{0}^{\\prime}=x_{2}^{\\prime}-x_{1}^{\\prime}"}, {"sample_id": "0ae0ab7019ee6abe", "reference": "\\frac{y_{n}}{x_{n}}\\frac{X}{Y}=\\frac{x/x_{n}}{y/y_{n}}"}, {"sample_id": "bbd7f6429bbd3814", "reference": "l_{n}=kl_{n}\\cdot\\frac{b_{n}}{b_{a}}\\cdot\\frac{s_{n}}{s_{a}}"}, {"sample_id": "6ec266497fce439c", "reference": "I_{x}(M)/I_{x}^{n}(M)"}, {"sample_id": "9fe8f6c3584010a4", "reference": "(\\begin{matrix}1\\\\ \\frac{c}{\\rho}\\end{matrix}),(\\begin{matrix}1\\\\ -\\frac{c}{\\rho}\\end{matrix})"}, {"sample_id": "f9a8a15f5fc14eea", "reference": "F=\\frac{1}{4\\pi\\epsilon_{r}\\epsilon_{0}}\\frac{q_{1}q_{2}}{r^{2}}"}, {"sample_id": "e255103cace52205", "reference": "(\\frac{3}{\\sqrt{10}},\\frac{-1}{\\sqrt{6}},\\frac{4}{\\sqrt{3}},0)"}, {"sample_id": "d7308067723930df", "reference": "X_{i}=[X_{1i};X_{2i}]"}, {"sample_id": "829b32ae72e56518", "reference": "(\\Psi_{n}x)_{k}=CA^{k}x"}, {"sample_id": "e298b11b9b7f5c3f", "reference": "a^{2}\\cdot(2\\sqrt{3}+\\frac{\\pi}{6}-3)"}, {"sample_id": "a4610173f78116b9", "reference": "\\Delta\\langle[B^{\\dagger}]^{J}B^{K}\\rangle"}, {"sample_id": "8ea7c442d210df8b", "reference": "R_{12,34}=\\frac{V_{34}}{I_{12}}"}, {"sample_id": "42d409ba3477288e", "reference": "\\frac{1}{2}(2-\\frac{6}{4})=\\frac{1}{4}"}, {"sample_id": "ae8464143969870a", "reference": "\\underline{\\underline{A_{\\epsilon}}}^{T}=\\underline{\\underline{A_{\\sigma}}}^{-1}"}, {"sample_id": "86467d979ffb251f", "reference": "(z_{1it},...,z_{kit})^{T}"}, {"sample_id": "a0ea52913aeec96b", "reference": "p_{n+1}=2+\\sum_{i=1}^{n}g_{i}"}, {"sample_id": "08ac15b95b20f464", "reference": "f^{*}(\\frac{x^{*}}{a})"}, {"sample_id": "a3f3bc49c0c930da", "reference": "E_{i}=C\\frac{M_{i}}{N_{i}}"}, {"sample_id": "a6e48c68dc631e84", "reference": "N_{1}^{c}=(\\frac{3}{4\\pi})^{1/2}"}, {"sample_id": "68eb4306d5cb84af", "reference": "F^{m}[x_{1},x_{2},...,x_{n}]"}, {"sample_id": "f0e9f7761e27c646", "reference": "r_{Y,i}=y_{i}-\\langle w_{Y}^{*},z_{i}\\rangle"}, {"sample_id": "82b4b98830bac089", "reference": "f(x_{t},t)=x_{t}e^{\\theta t}"}, {"sample_id": "47e685a94c7ef963", "reference": "\\frac{4}{3}\\pi p_{f}^{3}(\\vec{r})"}, {"sample_id": "b1d6dc2366efdd95", "reference": "I=\\frac{P_{0}}{\\Omega|r|^{2}}"}, {"sample_id": "73fc6eb651d55e2f", "reference": "0=X_{0}\\le X_{t_{1}}\\le\\cdot\\cdot\\cdot"}, {"sample_id": "b4cf948124235b9c", "reference": "CO=\\frac{VO_{2}}{C_{a}-C_{v}}"}, {"sample_id": "4116669b16d15165", "reference": "Da_{i}=a_{i}D+a_{i}^{\\prime}"}, {"sample_id": "6d6153aef947dfb4", "reference": "[a_{1},a_{2},...,a_{n}]"}, {"sample_id": "c4ecc7112957b78e", "reference": "xN_{2}z\\phi_{1}=N_{1}\\phi_{2}z"}, {"sample_id": "e8ce9b04260b524b", "reference": "t_{ik}=\\sum_{j}c_{ij}c_{jk}"}, {"sample_id": "7e058cc1c2507c0c", "reference": "\\lambda^{*}\\in BV[t_{0},t_{f}]"}, {"sample_id": "c8897c76e3a6249f", "reference": "|h|^{\\frac{1}{2}}=r_{0}^{2}sin\\theta"}, {"sample_id": "fc497c055502604a", "reference": "\\{u_{j}\\}_{j=1}^{p}\\in C^{p}"}, {"sample_id": "58936b2cd63f3d1e", "reference": "f^{\\prime}=f(\\frac{u^{\\prime}}{u}+\\frac{v^{\\prime}}{v})"}, {"sample_id": "90f51f32780d7e90", "reference": "L_{r},L_{t},L_{L}/10"}, {"sample_id": "5c49b7042557de71", "reference": "U_{2n}=\\frac{2U_{n}u_{n}}{U_{n}+u_{n}}"}, {"sample_id": "2f5237ad1b267210", "reference": "x_{k+1}=x_{k}+\\alpha p_{k}"}, {"sample_id": "22ff4022f617d51d", "reference": "(x_{i},y_{j};x_{i+1},y_{j+1})"}, {"sample_id": "4045eb696c13f2ef", "reference": "\\frac{dz}{dx}=\\alpha=\\frac{g^{\\prime}(0)}{f^{\\prime}(0)}"}, {"sample_id": "14fcce767c061258", "reference": "E_{d}=\\frac{P}{Q_{d}}\\times\\frac{dQ_{d}}{dP}"}, {"sample_id": "2a396f0f5462d00b", "reference": "\\frac{dx_{i}}{dt}=x_{i}f_{i}(x)"}, {"sample_id": "2f80a424ff58410c", "reference": "r_{CM}=\\frac{1}{N}\\sum_{i=1}^{N}r^{(i)}"}, {"sample_id": "0f8caba52a726db5", "reference": "\\tilde{u}=\\sum_{i=1}^{n}u_{i}\\tilde{\\omega}^{i}"}, {"sample_id": "fb929ec83fd8fa9c", "reference": "R=\\frac{1}{M}\\sum_{i=1}^{n}m_{i}r_{i}"}, {"sample_id": "df9a8a0e4ff55ed1", "reference": "E[\\varphi]=\\int_{M}|d\\varphi|^{2}dV"}, {"sample_id": "eba258111a174f95", "reference": "S_{Z}=B^{\\frac{1}{2}}\\cdot T_{Z}."}, {"sample_id": "4ad1791c3ac4e823", "reference": "a_{1}\\frac{r^{n}-1}{r-1}"}, {"sample_id": "961f1725c9619a97", "reference": "\\omega_{\\{(k,i),(k^{\\prime},i^{\\prime}),(k^{\\prime\\prime},i^{\\prime\\prime})\\}}"}, {"sample_id": "0de4a0511cf93332", "reference": "r_{1},r_{2},...,r_{100n}"}, {"sample_id": "14a8aeb5b23cb09c", "reference": "\\frac{d^{2}\\theta}{dt^{2}}+1=0"}, {"sample_id": "0c734ef611811291", "reference": "D_{0}=\\frac{\\alpha^{2}h}{3n}I_{s}"}, {"sample_id": "6e5d8965eea2fe34", "reference": "\\alpha^{\\prime},\\alpha^{\\prime\\prime}\\in\\Phi^{+}(\\gamma)"}, {"sample_id": "0779103d3ae48bea", "reference": "\\frac{1}{(i\\omega-\\xi_{1})^{2}-\\xi_{2}^{2}}"}, {"sample_id": "a7626088950ed74f", "reference": "D_{ii}=\\frac{\\sigma_{i}}{\\sigma_{i}^{2}+\\alpha^{2}}"}, {"sample_id": "7792ec7ed67b4a88", "reference": "\\sum_{i=a+1}^{b}\\frac{1}{i}"}, {"sample_id": "2df2fe901d05cfbb", "reference": "dt=\\frac{r_{0}d\\phi}{1\\pm\\omega r_{0}}"}, {"sample_id": "ce4a03a2e78b9c94", "reference": "\\omega_{\\{(k,i),(k^{\\prime},i^{\\prime}),(k^{\\prime\\prime},i^{\\prime\\prime})\\}}"}, {"sample_id": "e0a9a03632e1fecb", "reference": "\\eta_{inh}=\\frac{ln\\eta_{rel}}{c}"}, {"sample_id": "c3d4650c929cd1f1", "reference": "S_{ijk}\\rightarrow S_{ij}(\\omega_{k})"}, {"sample_id": "46a4ab1c5a7793ab", "reference": "I=\\frac{P}{A}=\\frac{P}{4\\pi r^{2}}"}, {"sample_id": "8adec7e6e2a354a8", "reference": "x^{\\prime}=\\sqrt{1-\\frac{v^{2}}{c^{2}}}"}, {"sample_id": "cab2833a2228e8f7", "reference": "I_{n}=[a_{n},b_{n}]"}, {"sample_id": "ff3b259c39318094", "reference": "u^{\\pm i}\\rightarrow e^{\\pm i\\phi}u^{\\pm i}"}, {"sample_id": "6c925137e0e58279", "reference": "S(w)=\\sum_{w_{i}>0}w_{i}"}, {"sample_id": "07b600c18abe2d7a", "reference": "\\int\\frac{e^{-2x^{2}}}{x}"}, {"sample_id": "68950c9a443dc23e", "reference": "E_{h}=\\alpha^{2}m_{e}c^{2}"}, {"sample_id": "db684248a959e337", "reference": "2^{2^{2^{2^{2^{2}}}}}-3"}, {"sample_id": "45066c0ee048f210", "reference": "lim_{n\\rightarrow\\infty}x_{n}-a_{n}=0"}, {"sample_id": "de9162d8be204a11", "reference": "B_{ij}=A_{ij}^{\\frac{1}{2}}"}, {"sample_id": "87aa38fdc9d3be37", "reference": "H_{n}^{(r)}=\\sum_{k=1}^{n}H_{k}^{(r-1)}"}, {"sample_id": "653967fdd473838b", "reference": "M_{p}=(bd^{2}/4)\\sigma_{y}"}, {"sample_id": "a00c5fa6b4ef6cf9", "reference": "\\upsilon_{in}=\\upsilon_{s}\\frac{R_{in}}{R_{S}+R_{in}}"}, {"sample_id": "6c488508afdb8676", "reference": "af^{*}(\\frac{x^{*}}{a})"}, {"sample_id": "db61ac6189817ca0", "reference": "\\sum_{i=1}^{n}W_{i}\\times F_{i}="}, {"sample_id": "9fb85dbd5e24233d", "reference": "\\frac{d^{2}x}{dt^{2}}+\\frac{k}{m}x=0"}, {"sample_id": "3776505931da8d2a", "reference": "Q_{j}=\\frac{\\partial P}{\\partial\\theta^{j}}|_{\\theta=\\theta_{0}}"}, {"sample_id": "d17f966134b8733b", "reference": "\\phi^{\\prime}=\\frac{e\\phi}{T_{e}}"}, {"sample_id": "a6894e5aa7ab31a8", "reference": "(\\frac{R}{M})^{j}P_{j}"}, {"sample_id": "3fca2cfc516820d4", "reference": "P_{A}=\\sum_{i}\\langle u_{i},\\cdot\\rangle u_{i}"}, {"sample_id": "c30aa72501fd0a9a", "reference": "Y_{12}=\\frac{-Z_{12}}{|Z|}"}, {"sample_id": "7f4260b608df5cf9", "reference": "\\int\\sqrt{1-x^{2}}dx"}, {"sample_id": "d44b20bffd140daf", "reference": "\\Sigma_{k}^{P}=\\Sigma_{k+1}^{P}"}, {"sample_id": "a1e2923dac814f89", "reference": "\\zeta(s)=\\prod_{p\\in P}\\frac{1}{1-p^{-s}}"}, {"sample_id": "6408d139b7c69ae4", "reference": "\\frac{1}{|A|}\\sum_{a\\in A}f(a)"}, {"sample_id": "3bfe2a05371645e2", "reference": "x_{k+1}=x_{k}+\\frac{1}{m}"}, {"sample_id": "47d227ff597d1e2b", "reference": "P=\\frac{W}{t}=\\frac{1}{2}\\frac{F^{2}}{m}t"}, {"sample_id": "ba9ae7366f8ae9d2", "reference": "\\sigma_{kl}\\equiv\\frac{i}{2}[\\gamma_{k},\\gamma_{l}]"}, {"sample_id": "c5699d983321b026", "reference": "\\Phi=\\sum_{e}\\sum_{i=1}^{n_{e}}\\frac{c_{e}}{i}"}, {"sample_id": "8125a51a8666c43b", "reference": "\\prod_{i\\subseteq\\Sigma}M_{i}/U"}, {"sample_id": "50317140be08f04a", "reference": "\\prod_{x}ax=Ca^{x}\\Gamma(x)"}, {"sample_id": "2b3f220358976730", "reference": "b^{2}=p^{2}+2pq+q^{2}"}, {"sample_id": "164da554e1fa5e83", "reference": "T_{t}=e^{t\\frac{d}{dx}}"}, {"sample_id": "adcdb73d18da5800", "reference": "E(X_{i})=\\frac{nK_{i}}{N}"}, {"sample_id": "d67be7a0c829f94f", "reference": "\\sqrt{1},\\sqrt{2},\\sqrt{3},\\sqrt{4},\\sqrt{5}"}, {"sample_id": "10f731d3a4043228", "reference": "\\frac{\\partial V}{\\partial p_{1}}=-\\lambda x_{1}^{m}"}, {"sample_id": "06a9c0cef44ba669", "reference": "\\sum_{w\\in V}f_{i}(u,w)=0"}, {"sample_id": "ed6c16ddf60e1af5", "reference": "\\Omega=\\sqrt{|\\chi_{g,e}|^{2}+\\delta^{2}}"}, {"sample_id": "12d4141dc38607c6", "reference": "(A^{-1})_{ji}=|A|_{ij}^{-1}"}, {"sample_id": "8d798a93357c7a4c", "reference": "\\psi=1-\\phi(\\frac{1-\\psi^{\\prime}}{\\phi^{\\prime}})"}, {"sample_id": "83c9e649e28c0888", "reference": "ch(E)=\\sum e^{\\eta_{i}}"}, {"sample_id": "eb98dc504422da7e", "reference": "\\frac{5\\cdot\\pi}{3(\\sqrt{6}+\\sqrt{2})}"}, {"sample_id": "574600f696558ff8", "reference": "L_{1}=\\frac{-(R_{M}+R_{S})}{sL_{M}}"}, {"sample_id": "1f291a7bdf32fd53", "reference": "\\partial_{x}\\eta=\\eta^{\\prime}"}, {"sample_id": "a0ee2d04be6a06f8", "reference": "V=\\frac{n_{d}-1}{n_{F}-n_{C}}"}, {"sample_id": "026fd85034106735", "reference": "T^{-1}=(T_{b}^{a})^{-1}"}, {"sample_id": "468826a44c88208f", "reference": "D_{x}=\\frac{1}{i}\\frac{\\partial}{\\partial x}"}, {"sample_id": "87fda466366412d2", "reference": "lim_{t\\rightarrow0^{+}}f(t)^{g(t)}=1"}, {"sample_id": "ebbd5091bae2ef51", "reference": "p(\\theta|X_{t},A_{t},O_{fg})"}, {"sample_id": "1a70a5746d3296cd", "reference": "\\frac{dx_{i}}{dt}=x_{i}f_{i}(x)"}, {"sample_id": "c389a13ae8836667", "reference": "\\Pi=-\\tau_{ij}^{r}\\overline{S_{ij}}"}, {"sample_id": "e63c53ac68d8c0b6", "reference": "\\Gamma=\\frac{\\partial\\Delta}{\\partial S}=\\frac{\\partial^{2}V}{\\partial S^{2}}"}, {"sample_id": "d44f2646732953fa", "reference": "R(t)=\\frac{R_{+}-gR_{-}}{1-g}"}, {"sample_id": "22c42e44a0171fd7", "reference": "\\sqrt{A^{*}A}=U|\\Lambda|U^{*}"}, {"sample_id": "b53caaa1d5786cd7", "reference": "|T_{0}^{L}|+|T_{0}^{R}|"}, {"sample_id": "dc5da9b47cb6f2f0", "reference": "(\\lambda_{i}^{+},\\lambda_{i}^{-})"}, {"sample_id": "9b20d56b99a70803", "reference": "\\underline{\\underline{A_{\\epsilon}}}^{T}=\\underline{\\underline{A_{\\sigma}}}^{-1}"}, {"sample_id": "fe0e1f2f7cacf6dc", "reference": "\\Lambda_{0}^{0}=\\Lambda_{1}^{1}=cosh\\phi"}]'''

ROOT = Path('/kaggle/working')
ROOT.mkdir(exist_ok=True)
RESULT_PATH = ROOT / 'stage_result.json'


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def write_json(path, value):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def write_result(status, extra=None):
    payload = {
        'pipeline': 'write2math-kaggle-7stage',
        'run_id': PIPELINE_RUN_ID,
        'stage': STAGE,
        'stage_name': STAGE_NAME,
        'status': status,
        'smoke': SMOKE,
        'kernel': f'{KAGGLE_OWNER}/{KERNEL_SLUG}',
        'timestamp': now_iso(),
        'config': STAGE_CONFIG,
    }
    if extra:
        payload.update(extra)
    write_json(RESULT_PATH, payload)
    return payload


def find_kernel_output(slug):
    if not slug:
        return None
    candidates = [
        Path('/kaggle/input/notebooks') / KAGGLE_OWNER / slug,
        Path('/kaggle/input') / slug,
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    base = Path('/kaggle/input')
    if base.exists():
        for candidate in base.rglob(slug):
            if candidate.is_dir():
                return candidate
    return None


def find_model_dir(root):
    if root is None or not Path(root).exists():
        raise FileNotFoundError(f'Model root not found: {root}')
    root = Path(root)
    names = ['best_model', 'texteller-finetuned-v4', 'texteller-finetuned-v5', 'texteller-finetuned-v6']
    for name in names:
        candidate = root / name
        if (candidate / 'model.safetensors').exists() or (candidate / 'config.json').exists():
            return candidate
    for candidate in root.rglob('model.safetensors'):
        return candidate.parent
    for candidate in root.rglob('config.json'):
        if 'tokenizer_config.json' not in candidate.name:
            return candidate.parent
    raise FileNotFoundError(f'No model directory found under {root}')


def count_files_and_bytes(path):
    path = Path(path)
    if not path.exists():
        return 0, 0
    files = [item for item in path.rglob('*') if item.is_file()]
    return len(files), sum(item.stat().st_size for item in files)


def normalize(value):
    return ''.join(str(value).split())


def clean_prediction(prediction):
    cleaned = prediction.strip()
    if cleaned.startswith(r'\[') and cleaned.endswith(r'\]'):
        cleaned = cleaned[2:-2]
    return cleaned


def smoke_main():
    started = time.time()
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    cuda_available = torch.cuda.is_available()
    gpu_count = torch.cuda.device_count()
    vram_gb = []
    if cuda_available:
        for index in range(gpu_count):
            vram_gb.append(round(torch.cuda.get_device_properties(index).total_memory / (1024 ** 3), 2))

    true_w = torch.arange(1, 9, dtype=torch.float32, device=device).reshape(8, 1) / 10.0
    torch.manual_seed(20261226 + STAGE)
    train_x = torch.randn(256, 8, device=device)
    train_y = train_x @ true_w + 0.05 * torch.randn(256, 1, device=device)
    torch.manual_seed(20261226)
    val_x = torch.randn(64, 8, device=device)
    val_y = val_x @ true_w

    if STAGE == 7:
        prev_root = find_kernel_output(PREV_KERNEL_SLUG)
        prev_result = read_json(prev_root / 'stage_result.json')
        if prev_result.get('status') != 'SUCCEEDED':
            raise RuntimeError('Previous stage result is not successful')
        model = torch.nn.Linear(8, 1).to(device)
        prev_model_path = prev_root / 'best_model' / 'smoke_model.pt'
        if not prev_model_path.exists():
            raise FileNotFoundError(f'Previous smoke checkpoint not found: {prev_model_path}')
        model.load_state_dict(torch.load(prev_model_path, map_location=device, weights_only=True))
        model.eval()
        with torch.no_grad():
            pred = model(val_x)
            mse = float(torch.mean((pred - val_y) ** 2).item())
        score = max(0.0, 1.0 - mse)
        export_dir = ROOT / 'production_export'
        export_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(prev_model_path, export_dir / 'smoke_model.pt')
        report = {
            'model': 'smoke-final',
            'dataset': 'synthetic smoke benchmark',
            'exact': int(round(score * 20)),
            'total': 20,
            'accuracy': score,
            'mean_squared_error': mse,
            'validation_history': prev_result.get('validation_history', []),
            'selected_stage': prev_result.get('best_stage', STAGE - 1),
        }
        write_json(ROOT / 'benchmark_report.json', report)
        write_json(ROOT / 'pipeline_manifest.json', {
            'pipeline': 'write2math-kaggle-7stage',
            'run_id': PIPELINE_RUN_ID,
            'mode': 'smoke',
            'final_stage': STAGE,
            'selected_stage': report['selected_stage'],
            'benchmark_report': 'benchmark_report.json',
            'production_export': 'production_export',
            'finished_at': now_iso(),
        })
        files, size = count_files_and_bytes(export_dir)
        write_result('SUCCEEDED', {
            'best_model': 'production_export',
            'best_model_files': files,
            'best_model_bytes': size,
            'benchmark_report': 'benchmark_report.json',
            'pipeline_manifest': 'pipeline_manifest.json',
            'production_export': 'production_export',
            'final_benchmark_exact': report['exact'],
            'final_benchmark_total': report['total'],
            'final_benchmark_accuracy': report['accuracy'],
            'val_loss': mse,
            'validation_history': report['validation_history'],
            'best_stage': report['selected_stage'],
            'device': str(device),
            'cuda_available': cuda_available,
            'gpu_count': gpu_count,
            'vram_gb': vram_gb,
            'duration_seconds': round(time.time() - started, 3),
        })
        return

    if STAGE == 1:
        model = torch.nn.Linear(8, 1).to(device)
        prev_state = None
        prev_val_loss = None
        validation_history = []
    else:
        prev_root = find_kernel_output(PREV_KERNEL_SLUG)
        prev_result = read_json(prev_root / 'stage_result.json')
        if prev_result.get('status') != 'SUCCEEDED':
            raise RuntimeError('Previous stage result is not successful')
        prev_model_path = prev_root / 'best_model' / 'smoke_model.pt'
        if not prev_model_path.exists():
            raise FileNotFoundError(f'Previous smoke checkpoint not found: {prev_model_path}')
        prev_state = torch.load(prev_model_path, map_location=device, weights_only=True)
        model = torch.nn.Linear(8, 1).to(device)
        model.load_state_dict(prev_state)
        prev_val_loss = prev_result.get('val_loss')
        validation_history = prev_result.get('validation_history', [])

    optimizer = torch.optim.Adam(model.parameters(), lr=0.01)
    model.train()
    for _ in range(30):
        optimizer.zero_grad()
        loss = torch.mean((model(train_x) - train_y) ** 2)
        loss.backward()
        optimizer.step()

    model.eval()
    with torch.no_grad():
        val_mse = float(torch.mean((model(val_x) - val_y) ** 2).item())

    latest_dir = ROOT / 'latest_model'
    latest_dir.mkdir(parents=True, exist_ok=True)
    torch.save(model.state_dict(), latest_dir / 'smoke_model.pt')

    if SIMULATE_FAILURE:
        raise RuntimeError('Simulated failure after saving a partial latest checkpoint')

    improved = prev_val_loss is None or val_mse < float(prev_val_loss)
    best_state = model.state_dict() if improved else prev_state
    best_dir = ROOT / 'best_model'
    best_dir.mkdir(parents=True, exist_ok=True)
    torch.save(best_state, best_dir / 'smoke_model.pt')

    best_val_loss = val_mse if improved else float(prev_val_loss)
    best_stage = STAGE if improved else validation_history[-1]['stage'] if validation_history else STAGE - 1
    validation_history.append({
        'stage': STAGE,
        'stage_name': STAGE_NAME,
        'val_loss': best_val_loss,
        'latest_val_loss': val_mse,
        'improved': improved,
        'selected_stage': best_stage,
    })
    files, size = count_files_and_bytes(best_dir)
    write_result('SUCCEEDED', {
        'best_model': 'best_model',
        'best_model_files': files,
        'best_model_bytes': size,
        'latest_model': 'latest_model',
        'val_loss': best_val_loss,
        'prev_val_loss': prev_val_loss,
        'latest_val_loss': val_mse,
        'improved': improved,
        'best_stage': best_stage,
        'validation_history': validation_history,
        'device': str(device),
        'cuda_available': cuda_available,
        'gpu_count': gpu_count,
        'vram_gb': vram_gb,
        'duration_seconds': round(time.time() - started, 3),
    })


def real_main():
    started = time.time()
    subprocess.check_call([
        sys.executable, '-m', 'pip', 'install', '-q', '--upgrade',
        'transformers==4.47.0', 'huggingface_hub==0.36.2',
    ])
    import requests
    import pyarrow.parquet as pq
    from datasets import concatenate_datasets, load_dataset
    from PIL import Image, ImageEnhance, ImageFilter
    from transformers import AutoImageProcessor, AutoTokenizer, Trainer, TrainingArguments, VisionEncoderDecoderModel

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    cuda_available = torch.cuda.is_available()
    gpu_count = torch.cuda.device_count()
    vram_gb = []
    if cuda_available:
        for index in range(gpu_count):
            vram_gb.append(round(torch.cuda.get_device_properties(index).total_memory / (1024 ** 3), 2))
    per_device_batch = 4 if (cuda_available and vram_gb and min(vram_gb) >= 20.0) else 2
    grad_accum = 2 if per_device_batch == 4 else 4

    model_id = 'Ji-Ha/TexTeller3'
    if STAGE == 1:
        baseline_root = find_kernel_output(BASELINE_KERNEL_SLUG)
        if baseline_root is None:
            raise FileNotFoundError(f'Baseline kernel source not mounted: {BASELINE_KERNEL_SLUG}')
        base_model_path = find_model_dir(baseline_root)
        prev_result = {'status': 'BASELINE', 'val_accuracy': None}
        prev_best_model_path = None
        validation_history = []
    else:
        prev_root = find_kernel_output(PREV_KERNEL_SLUG)
        if prev_root is None:
            raise FileNotFoundError(f'Previous stage kernel source not mounted: {PREV_KERNEL_SLUG}')
        prev_result = read_json(prev_root / 'stage_result.json')
        if prev_result.get('status') != 'SUCCEEDED':
            raise RuntimeError('Previous stage result is not successful')
        prev_best_model_path = prev_root / 'best_model'
        if not (prev_best_model_path / 'model.safetensors').exists():
            raise FileNotFoundError(f'Previous best checkpoint not found: {prev_best_model_path}')
        base_model_path = prev_best_model_path
        validation_history = prev_result.get('validation_history', [])

    print('device:', device, 'gpus:', gpu_count, 'vram_gb:', vram_gb, flush=True)
    print('base_model_path:', base_model_path, flush=True)

    processor = AutoImageProcessor.from_pretrained(model_id)
    tokenizer = AutoTokenizer.from_pretrained(str(base_model_path))
    model = VisionEncoderDecoderModel.from_pretrained(str(base_model_path)).to(device).eval()
    model.config.decoder_start_token_id = tokenizer.bos_token_id
    model.config.pad_token_id = tokenizer.pad_token_id
    model.config.eos_token_id = tokenizer.eos_token_id

    def predict_images(image_arrays, batch_size=4):
        predictions = []
        model.eval()
        for offset in range(0, len(image_arrays), batch_size):
            batch = image_arrays[offset:offset + batch_size]
            inputs = processor(images=batch, return_tensors='pt').pixel_values.to(device)
            with torch.inference_mode():
                ids = model.generate(inputs, max_new_tokens=512, num_beams=1)
            predictions.extend(tokenizer.batch_decode(ids, skip_special_tokens=True))
        return predictions

    def evaluate_dataset(dataset):
        arrays = [np.asarray(image.convert('L'))[:, :, None] for image in dataset['image']]
        predictions = predict_images(arrays)
        exact = 0
        details = []
        for row, prediction in zip(dataset, predictions):
            is_exact = normalize(clean_prediction(prediction)) == normalize(row['latex'])
            exact += int(is_exact)
            details.append({'sample_id': row.get('sample_id'), 'reference': row['latex'],
                            'prediction': prediction, 'exact': is_exact})
        return exact, len(details), details

    if STAGE == 7:
        labels = json.loads(HELDOUT_LABELS_JSON)
        data_dir = ROOT / 'heldout'
        data_dir.mkdir(exist_ok=True)
        shard = ROOT / 'mathwriting-test.parquet'
        url = 'https://huggingface.co/datasets/deepcopy/MathWriting-human/resolve/main/data/test-00000-of-00001-694f317d8b634199.parquet'
        if not shard.exists():
            response = requests.get(url, timeout=180)
            response.raise_for_status()
            shard.write_bytes(response.content)
        table = pq.read_table(shard, columns=['image', 'sample_id'])
        image_values = table['image'].combine_chunks()
        sample_ids = table['sample_id'].to_pylist()
        wanted = {row['sample_id'] for row in labels}
        by_id = {str(sample_id): image_values[i].as_py()['bytes'] for i, sample_id in enumerate(sample_ids)
                 if str(sample_id) in wanted}
        for row in labels:
            image_path = data_dir / f"{row['sample_id']}.jpg"
            image_path.write_bytes(by_id[row['sample_id']])
            row['image'] = str(image_path)
        arrays = [np.asarray(Image.open(row['image']).convert('L'))[:, :, None] for row in labels]
        predictions = predict_images(arrays)
        results = []
        for row, prediction in zip(labels, predictions):
            is_exact = normalize(clean_prediction(prediction)) == normalize(row['reference'])
            results.append({'sample_id': row['sample_id'], 'reference': row['reference'],
                            'prediction': prediction, 'exact': is_exact})
        exact = sum(int(item['exact']) for item in results)
        report = {
            'model': f'write2math-stage{STAGE}',
            'dataset': 'MathWriting-human test sample, 240',
            'exact': exact,
            'total': len(results),
            'accuracy': exact / len(results),
            'validation_history': validation_history,
            'selected_stage': prev_result.get('best_stage', STAGE - 1),
            'results': results,
        }
        write_json(ROOT / 'benchmark_report.json', report)
        export_dir = ROOT / 'production_export'
        if export_dir.exists():
            shutil.rmtree(export_dir)
        shutil.copytree(prev_best_model_path, export_dir)
        write_json(ROOT / 'pipeline_manifest.json', {
            'pipeline': 'write2math-kaggle-7stage',
            'run_id': PIPELINE_RUN_ID,
            'mode': 'full',
            'final_stage': STAGE,
            'selected_stage': report['selected_stage'],
            'benchmark_report': 'benchmark_report.json',
            'production_export': 'production_export',
            'exact': exact,
            'total': len(results),
            'accuracy': exact / len(results),
            'finished_at': now_iso(),
        })
        files, size = count_files_and_bytes(export_dir)
        write_result('SUCCEEDED', {
            'best_model': 'production_export',
            'best_model_files': files,
            'best_model_bytes': size,
            'benchmark_report': 'benchmark_report.json',
            'pipeline_manifest': 'pipeline_manifest.json',
            'production_export': 'production_export',
            'final_benchmark_exact': exact,
            'final_benchmark_total': len(results),
            'final_benchmark_accuracy': exact / len(results),
            'val_accuracy': prev_result.get('val_accuracy'),
            'best_stage': report['selected_stage'],
            'validation_history': validation_history,
            'device': str(device),
            'cuda_available': cuda_available,
            'gpu_count': gpu_count,
            'vram_gb': vram_gb,
            'duration_seconds': round(time.time() - started, 3),
        })
        return

    train_full = load_dataset('deepcopy/MathWriting-human', split='train')
    val_full = load_dataset('deepcopy/MathWriting-human', split='val')
    val_ds = val_full.shuffle(seed=20261226).select(range(min(400, len(val_full))))

    # Optional: add cursive handwriting data to improve general handwriting coverage.
    if bool(STAGE_CONFIG.get('include_cursive', False)):
        try:
            cursive_name = STAGE_CONFIG.get('cursive_dataset', 'Teklia/IAM-line')
            cursive_split = STAGE_CONFIG.get('cursive_split', 'train')
            cursive_ds = load_dataset(cursive_name, split=cursive_split)
            # Normalize columns to image + latex.
            columns = list(cursive_ds.column_names)
            image_col = 'image' if 'image' in columns else columns[0]
            text_col = 'text' if 'text' in columns else ('label' if 'label' in columns else ('transcription' if 'transcription' in columns else columns[1]))
            keep = [image_col, text_col]
            cursive_ds = cursive_ds.remove_columns([c for c in columns if c not in keep])
            cursive_ds = cursive_ds.rename_columns({image_col: 'image', text_col: 'latex'})
            # Cap cursive samples so they do not dominate the math data.
            cap = int(STAGE_CONFIG.get('cursive_cap', 20000))
            if len(cursive_ds) > cap:
                cursive_ds = cursive_ds.shuffle(seed=seed).select(range(cap))
            # Repeat cursive data so it has meaningful weight.
            repeats = int(STAGE_CONFIG.get('cursive_repeats', 3))
            if repeats > 1:
                cursive_ds = concatenate_datasets([cursive_ds] * repeats)
            train_full = concatenate_datasets([train_full, cursive_ds])
            print(f'Added {len(cursive_ds)} cursive samples from {cursive_name}')
        except Exception as exc:
            print(f'WARNING: cursive data load failed, continuing with math only: {exc}')
    seed = 20261226 + STAGE
    max_examples = int(STAGE_CONFIG.get('max_examples', 60000))
    training_history = list(validation_history)

    if STAGE == 1:
        prev_val_accuracy = None
    else:
        prev_val_accuracy = prev_result.get('val_accuracy')

    if STAGE == 6:
        mine_ds = train_full.shuffle(seed=seed + 100).select(range(min(int(STAGE_CONFIG.get('mine_examples', 300)), len(train_full))))
        mine_arrays = [np.asarray(image.convert('L'))[:, :, None] for image in mine_ds['image']]
        mine_predictions = predict_images(mine_arrays)
        wrong_indices = []
        for index, (row, prediction) in enumerate(zip(mine_ds, mine_predictions)):
            if normalize(clean_prediction(prediction)) != normalize(row['latex']):
                wrong_indices.append(index)
        hard_ds = mine_ds.select(wrong_indices) if wrong_indices else None
        random_ds = train_full.shuffle(seed=seed).select(range(min(max_examples - (len(hard_ds) * 10 if hard_ds else 0), len(train_full))))
        if hard_ds is not None and len(hard_ds) > 0:
            repeats = max(1, min(10, 5000 // max(1, len(hard_ds))))
            hard_repeated = concatenate_datasets([hard_ds] * repeats)
            train_ds = concatenate_datasets([hard_repeated, random_ds])
        else:
            train_ds = random_ds
        train_ds = train_ds.shuffle(seed=seed + 1)
        hard_count = len(hard_ds) if hard_ds is not None else 0
    elif STAGE == 4:
        latex_list = train_full['latex']
        pattern = re.compile(r'(\\(rho|gamma|overline|sum|int|frac|sqrt|begin\{matrix\})|[DQ])')
        hard_indices = [index for index, latex in enumerate(latex_list) if pattern.search(latex)]
        hard_sample = random.Random(seed).sample(hard_indices, min(max_examples // 2, len(hard_indices)))
        all_sample = random.Random(seed + 1).sample(range(len(train_full)), min(max_examples - len(hard_sample), len(train_full)))
        train_ds = train_full.select(hard_sample + all_sample).shuffle(seed=seed + 2)
        hard_count = len(hard_sample)
    else:
        train_ds = train_full.shuffle(seed=seed).select(range(min(max_examples, len(train_full))))
        hard_count = 0

    augment = bool(STAGE_CONFIG.get('augment', False))

    def augment_image(image):
        if random.random() < 0.5:
            image = image.rotate(random.uniform(-4.0, 4.0), resample=Image.BILINEAR, fillcolor=255)
        if random.random() < 0.3:
            image = ImageEnhance.Contrast(image).enhance(random.uniform(0.85, 1.15))
        if random.random() < 0.2:
            image = image.filter(ImageFilter.MaxFilter(3) if random.random() < 0.5 else ImageFilter.MinFilter(3))
        if random.random() < 0.2:
            array = np.asarray(image).astype(np.int16)
            array = np.clip(array + np.random.normal(0, 6, array.shape), 0, 255).astype(np.uint8)
            image = Image.fromarray(array)
        return image

    def transform_batch(batch):
        pixel_values = []
        label_ids = []
        for image, formula in zip(batch['image'], batch['latex']):
            img = image.convert('L')
            if augment:
                img = augment_image(img)
            array = np.asarray(img)[:, :, None]
            pixel_values.append(processor(images=array, return_tensors='pt').pixel_values[0])
            label_ids.append(tokenizer(formula, truncation=True, max_length=512).input_ids)
        return {'pixel_values': pixel_values, 'labels': label_ids}

    train_ds = train_ds.with_transform(transform_batch)

    def collate(examples):
        return {
            'pixel_values': torch.stack([example['pixel_values'] for example in examples]),
            'labels': torch.nn.utils.rnn.pad_sequence(
                [torch.tensor(example['labels'], dtype=torch.long) for example in examples],
                batch_first=True, padding_value=-100),
        }

    if STAGE == 1:
        model.eval()
        prev_exact, prev_total, _ = evaluate_dataset(val_ds)
        prev_val_accuracy = prev_exact / prev_total

    training_args = TrainingArguments(
        output_dir=str(ROOT / 'trainer_out'),
        max_steps=int(STAGE_CONFIG.get('max_steps', 3500)),
        per_device_train_batch_size=per_device_batch,
        gradient_accumulation_steps=grad_accum,
        learning_rate=float(STAGE_CONFIG.get('lr', 5e-6)),
        warmup_ratio=float(STAGE_CONFIG.get('warmup_ratio', 0.03)),
        weight_decay=float(STAGE_CONFIG.get('weight_decay', 0.01)),
        lr_scheduler_type=STAGE_CONFIG.get('lr_scheduler_type', 'linear'),
        fp16=torch.cuda.is_available(),
        evaluation_strategy='no',
        save_strategy='steps',
        save_steps=1000,
        save_total_limit=1,
        report_to='none',
        remove_unused_columns=False,
        dataloader_num_workers=2,
        logging_steps=100,
    )
    trainer = Trainer(model=model, args=training_args, train_dataset=train_ds, data_collator=collate)
    trainer.train()
    latest_dir = ROOT / 'latest_model'
    if latest_dir.exists():
        shutil.rmtree(latest_dir)
    latest_dir.mkdir(parents=True)
    trainer.save_model(str(latest_dir))
    tokenizer.save_pretrained(latest_dir)
    shutil.rmtree(ROOT / 'trainer_out', ignore_errors=True)

    if SIMULATE_FAILURE:
        raise RuntimeError('Simulated failure after saving latest model')

    model = VisionEncoderDecoderModel.from_pretrained(str(latest_dir)).to(device).eval()
    latest_exact, latest_total, _ = evaluate_dataset(val_ds)
    latest_val_accuracy = latest_exact / latest_total

    if STAGE == 1:
        better = prev_val_accuracy is None or latest_val_accuracy > prev_val_accuracy
    else:
        better = latest_val_accuracy > float(prev_val_accuracy)

    best_dir = ROOT / 'best_model'
    if best_dir.exists():
        shutil.rmtree(best_dir)
    if better:
        shutil.copytree(latest_dir, best_dir)
        best_val_accuracy = latest_val_accuracy
        best_stage = STAGE
    else:
        shutil.copytree(base_model_path, best_dir)
        best_val_accuracy = float(prev_val_accuracy)
        best_stage = prev_result.get('best_stage', STAGE - 1)

    training_history.append({
        'stage': STAGE,
        'stage_name': STAGE_NAME,
        'val_accuracy': best_val_accuracy,
        'latest_val_accuracy': latest_val_accuracy,
        'improved': better,
        'selected_stage': best_stage,
    })
    files, size = count_files_and_bytes(best_dir)
    write_result('SUCCEEDED', {
        'best_model': 'best_model',
        'best_model_files': files,
        'best_model_bytes': size,
        'latest_model': 'latest_model',
        'val_accuracy': best_val_accuracy,
        'prev_val_accuracy': prev_val_accuracy,
        'latest_val_accuracy': latest_val_accuracy,
        'val_exact': int(round(best_val_accuracy * latest_total)),
        'val_total': latest_total,
        'improved': better,
        'best_stage': best_stage,
        'validation_history': training_history,
        'trained_steps': int(STAGE_CONFIG.get('max_steps', 3500)),
        'train_examples': len(train_ds),
        'hard_symbol_examples': hard_count,
        'augmentation': augment,
        'per_device_batch_size': per_device_batch,
        'gradient_accumulation_steps': grad_accum,
        'device': str(device),
        'cuda_available': cuda_available,
        'gpu_count': gpu_count,
        'vram_gb': vram_gb,
        'duration_seconds': round(time.time() - started, 3),
    })


def main():
    try:
        if SMOKE:
            smoke_main()
        else:
            real_main()
    except Exception as exc:
        write_result('FAILED', {'error': str(exc), 'traceback': traceback.format_exc()})
        raise


if __name__ == '__main__':
    main()
