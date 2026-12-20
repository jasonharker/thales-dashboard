// Jenkinsfile for thales-dashboard. Every branch and PR is leak-scanned, checked, smoke-tested,
// built and scanned. Only main pushes the image and bumps the manifest, so a merge to main
// deploys, and an image that fails Trivy never reaches the registry.

pipeline {
    agent {
        kubernetes {
            yaml """
apiVersion: v1
kind: Pod
metadata:
  labels:
    jenkins: agent
spec:
  serviceAccountName: jenkins-agent
  containers:
  - name: node
    image: node:24.21.0-alpine
    command:
    - sleep
    args:
    - 99d
    resources:
      requests:
        memory: 512Mi
      limits:
        memory: 1536Mi
  - name: gitleaks
    image: zricethezav/gitleaks:v8.30.1
    command:
    - sleep
    args:
    - 99d
  # Snapshotting the build stage's node_modules OOMs at the namespace's 1Gi default.
  - name: kaniko
    image: gcr.io/kaniko-project/executor:debug
    command:
    - sleep
    args:
    - 99d
    resources:
      requests:
        memory: 512Mi
      limits:
        memory: 4Gi
  - name: git
    image: alpine/git:2.54.0
    command:
    - sleep
    args:
    - 99d
  - name: trivy
    image: aquasec/trivy:0.74.0
    command:
    - sleep
    args:
    - 99d
  - name: crane
    image: gcr.io/go-containerregistry/crane:debug@sha256:e78770b31258a3846f878036d9c1f63fbe4c871f9f56990bf77fd95c013e3c1b
    command:
    - sleep
    args:
    - 99d
"""
        }
    }

    environment {
        REGISTRY = '10.10.20.31:5000'
        IMAGE_NAME = 'thales-dashboard'
        MANIFEST_REPO = 'git@github.com:jasonharker/thales-kubernetes.git'
        MANIFEST_FILE = 'apps/lemp/web-app-deployment.yaml'
    }

    stages {
        stage('Leak Scan') {
            steps {
                // The repo is public: scan every commit, not just the checkout.
                container('git') {
                    sh '''
                        git config --global --add safe.directory "$PWD"
                        if [ "$(git rev-parse --is-shallow-repository)" = true ]; then git fetch --quiet --unshallow; fi
                    '''
                }
                container('gitleaks') {
                    sh '''
                        git config --global --add safe.directory "$PWD"
                        gitleaks git --config .gitleaks.toml --redact --no-banner -v .
                    '''
                }
            }
        }

        stage('Check, Build, Smoke') {
            steps {
                container('node') {
                    sh '''
                        npm ci --no-audit --no-fund
                        npm run check
                        npm run build
                        npm run smoke
                    '''
                }
            }
        }

        stage('Build Image') {
            steps {
                container('kaniko') {
                    sh """
                        /kaniko/executor \\
                            --context=\$(pwd) \\
                            --dockerfile=Dockerfile \\
                            --destination=${REGISTRY}/${IMAGE_NAME}:${GIT_COMMIT.take(8)} \\
                            --no-push \\
                            --tar-path=image.tar \\
                            --insecure \\
                            --skip-tls-verify \\
                            --cache=true \\
                            --cache-repo=${REGISTRY}/${IMAGE_NAME}-cache
                    """
                }
            }
        }

        stage('Vulnerability Scan') {
            steps {
                container('trivy') {
                    sh 'trivy config --severity HIGH,CRITICAL --exit-code 1 Dockerfile'
                    sh 'trivy image --input image.tar --format json -o trivy-report.json'
                    archiveArtifacts artifacts: 'trivy-report.json', allowEmptyArchive: true
                    sh 'trivy image --input image.tar --severity CRITICAL --exit-code 1'
                }
            }
        }

        stage('Publish Image') {
            when { branch 'main' }
            steps {
                container('crane') {
                    sh "crane push --insecure image.tar ${REGISTRY}/${IMAGE_NAME}:${GIT_COMMIT.take(8)}"
                }
            }
        }

        stage('Deploy') {
            when { branch 'main' }
            steps {
                withCredentials([sshUserPrivateKey(credentialsId: 'github-ssh-deploy-key', keyFileVariable: 'SSH_KEY')]) {
                    container('git') {
                        sh """
                            git config --global user.email "243025617+jasonharker@users.noreply.github.com"
                            git config --global user.name "Jenkins CI"
                            mkdir -p ~/.ssh
                            cp ${SSH_KEY} ~/.ssh/id_ed25519
                            chmod 600 ~/.ssh/id_ed25519
                            ssh-keyscan github.com >> ~/.ssh/known_hosts

                            git clone ${MANIFEST_REPO} k8s-manifests
                            cd k8s-manifests
                            sed -i 's|image: .* # dashboard-image\$|image: ${REGISTRY}/${IMAGE_NAME}:${GIT_COMMIT.take(8)} # dashboard-image|' ${MANIFEST_FILE}
                            git diff ${MANIFEST_FILE}
                            git add ${MANIFEST_FILE}
                            git commit -m "🚀 Deploy ${IMAGE_NAME}:${GIT_COMMIT.take(8)} (build #${BUILD_NUMBER})" || echo "No changes to commit"
                            git push origin main
                        """
                    }
                }
            }
        }
    }

    post {
        success {
            script {
                if (env.BRANCH_NAME == 'main') {
                    echo "Deployed ${IMAGE_NAME}:${GIT_COMMIT.take(8)} — watch: kubectl -n lemp rollout status deploy/web-app"
                }
            }
        }
    }
}
